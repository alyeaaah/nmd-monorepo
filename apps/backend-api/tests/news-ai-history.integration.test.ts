import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { newsHistoryResponseSchema } from "@repo/shared-schema";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { newsService, toNewsDto } from "../src/modules/v1/news/news.service";
import { beginAiGeneration, recordAiAcceptance } from "../src/modules/v1/news/news-ai-provenance";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { Prisma } from "../src/generated/prisma/client";

test("AI request, generation and explicit acceptance are separate immutable staff history events", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async t => {
  assert.equal(new URL(process.env.DATABASE_URL ?? "").hostname, "127.0.0.1");
  t.after(async()=>{await prisma.$disconnect()});
  const tag = randomUUID().slice(0,8);
  const [writer, editor, unprivileged] = await Promise.all([
    fixtureUser([await fixtureRole("ai-history-writer-"+tag,["news.view","news.create","news.update","news.generate"])]),
    fixtureUser([await fixtureRole("ai-history-editor-"+tag,["news.view","news.update","news.publish"])]),
    fixtureUser([]),
  ]);
  const session = (u: typeof writer) => ({userId:u.user.id,ver:u.user.tokenVersion,interactive:true});
  const category = await prisma.newsCategory.create({data:{name:"AI history "+tag,slug:"ai-history-"+tag}});
  const draft = await newsService.create({title:"Synthetic story "+tag,author:"Fixture writer",categoryId:String(category.id),
    content:"<p>Manual draft</p>",metaDescription:"Synthetic summary",thumbnailUrl:"https://example.test/cover.png",thumbnailAltText:"Synthetic cover"},writer.user.id);
  const id = draft.id;
  const secret = "PRIVATE-HISTORY-MARKER-"+tag;
  const generate = async (version: number) => {
    const g = await prisma.$transaction(tx => beginAiGeneration(tx,session(writer),{
      newsId:id,baseVersion:version,provider:"fake",model:"fixture",templateVersion:"1",requestId:randomUUID(),
    }));
    await prisma.newsAiGeneration.update({where:{id:g.id},data:{outcome:"SUCCEEDED",suggestion:{marker:secret}}});
    return g.id;
  };
  const first = await generate(1);
  await prisma.newsAiGeneration.update({where:{id:first},data:{outcome:"DISCARDED",suggestion:Prisma.DbNull}});
  // Same base revision, distinct regeneration. Multiple requests cannot
  // collide with the one-event-per-review-action uniqueness contract.
  const second = await generate(1);
  async function accept(generationId:string, version:number){
    await prisma.$transaction(async tx=>{
      const r=await tx.newsRevision.findUniqueOrThrow({where:{newsId_version:{newsId:id,version:version-1}}});
      await tx.newsRevision.create({data:{newsId:id,version,authorUserId:writer.user.id,categoryId:r.categoryId,title:"Accepted "+tag+" v"+version,
        author:r.author,content:r.content,metaDescription:r.metaDescription,thumbnailUrl:r.thumbnailUrl,thumbnailAltText:r.thumbnailAltText}});
      await recordAiAcceptance(tx,session(writer),id,generationId,version);
    });
  }
  await accept(second,2);
  await newsService.review(id,2,"submit",session(writer));
  await newsService.review(id,2,"return",session(editor),"Review the fixture sources");
  const third = await generate(2);
  await accept(third,3);
  await newsService.review(id,3,"submit",session(writer));
  const before = await prisma.newsPublicationEvent.count({where:{newsId:id}});
  await assert.rejects(()=>newsService.review(id,2,"approve",session(editor),undefined,true),{status:409});
  assert.equal(await prisma.newsPublicationEvent.count({where:{newsId:id}}),before);
  await newsService.review(id,3,"approve",session(editor),undefined,true);

  const audit = newsHistoryResponseSchema.parse(await newsService.history(String(id),{limit:50}));
  const chronological = [...audit.data].reverse();
  const ai = chronological.filter(x=>x.aiGenerationId);
  assert.deepEqual(ai.map(x=>[x.kind,x.aiGenerationId,x.version]),[
    ["AI_GENERATION_REQUESTED",first,1],["AI_GENERATED",first,1],
    ["AI_GENERATION_REQUESTED",second,1],["AI_GENERATED",second,1],["AI_SUGGESTION_ACCEPTED",second,2],
    ["AI_GENERATION_REQUESTED",third,2],["AI_GENERATED",third,2],["AI_SUGGESTION_ACCEPTED",third,3],
  ]);
  assert.ok(ai.every(x=>x.actorKind==="STAFF_ACCOUNT"&&x.actorId===writer.user.id&&!x.feedback&&!x.aiAssistance));
  const returned=chronological.find(x=>x.kind==="RETURNED"&&x.version===2);
  const approved=chronological.find(x=>x.kind==="APPROVED"&&x.version===3);
  const release=chronological.find(x=>x.kind==="RELEASED"&&x.version===3);
  assert.ok(returned&&approved&&release);
  assert.ok(new Date(returned.occurredAt)<=new Date(ai[5].occurredAt));
  assert.equal(approved.actorKind,"HUMAN_REVIEWER");assert.equal(approved.actorId,editor.user.id);
  assert.equal(approved.aiEvidenceReviewed,true);assert.equal(approved.occurredAt,release.occurredAt);
  assert.equal(release.version,3);
  assert.ok(!JSON.stringify(audit).includes(secret));
  assert.equal(audit.nextCursor,null);
  // Numeric cursor still paginates AI and human rows without duplicates.
  const paged:string[]=[];let cursor:string|undefined;
  do {
    const page=newsHistoryResponseSchema.parse(await newsService.history(String(id),{limit:3,cursor}));
    paged.push(...page.data.map(x=>x.id));cursor=page.nextCursor??undefined;
  } while(cursor);
  assert.deepEqual(paged,audit.data.map(x=>x.id));
  const eventId=BigInt(ai[0].id);
  await assert.rejects(()=>prisma.newsPublicationEvent.update({where:{id:eventId},data:{occurredAt:new Date(0)}}));
  await assert.rejects(()=>prisma.newsPublicationEvent.delete({where:{id:eventId}}));
  assert.equal(await prisma.newsPublicationEvent.count({where:{newsId:id,aiGenerationId:first}}),2);
  const other=await newsService.create({title:"Other "+tag,author:"Fixture writer",categoryId:String(category.id),content:"<p>Other</p>",metaDescription:"Other",thumbnailUrl:"https://example.test/cover.png",thumbnailAltText:"Other cover"},writer.user.id);
  await assert.rejects(()=>newsService.history(String(other.id),{limit:3,cursor:ai[0].id}),{status:400});

  const api=createApp().listen(0,"127.0.0.1");await new Promise<void>(r=>api.once("listening",r));
  t.after(()=>{api.close()});
  const base="http://127.0.0.1:"+(api.address() as AddressInfo).port;
  const path=base+"/api/v1/admin/news/"+id+"/history";
  assert.ok([401,403].includes((await fetch(path)).status));
  assert.equal((await fetch(path,{headers:{Authorization:"Bearer "+unprivileged.token}})).status,403);
  const response=await fetch(path,{headers:{Authorization:"Bearer "+editor.token}});
  assert.equal(response.status,200);assert.match(response.headers.get("cache-control")??"",/no-store/);
  assert.ok(!JSON.stringify(await response.json()).includes(secret));
  const live=await newsService.findPublicById(String(id));assert.ok(live);
  const dto=toNewsDto(live);
  assert.ok(!JSON.stringify(dto).includes(third)&&!JSON.stringify(dto).includes("aiGenerationId")&&!JSON.stringify(dto).includes(secret));
  console.log("PASS distinct immutable AI request/generate/accept rows, regeneration and human return/approval/release, stable cursor, staff-only privacy");
});
