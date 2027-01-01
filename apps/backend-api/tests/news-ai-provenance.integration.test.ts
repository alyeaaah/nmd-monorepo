import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { newsService, toNewsDto } from "../src/modules/v1/news/news.service";
import { beginAiGeneration, requireGenerationAccess, recordAiAcceptance, expireUnusedAiSuggestions } from "../src/modules/v1/news/news-ai-provenance";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

test("generation provenance is private, survives edits, and never authorizes publication",{
  skip:process.env.RBAC_TEST_DATABASE!=="1",
},async t=>{
  assert.equal(new URL(process.env.DATABASE_URL??"").hostname,"127.0.0.1");
  const tag=randomUUID().slice(0,8);
  const role=await fixtureRole("ai-writer-"+tag,["news.view","news.create","news.update","news.generate"]);
  const noEditRole=await fixtureRole("ai-no-edit-"+tag,["news.view","news.generate"]);
  const manualRole=await fixtureRole("ai-manual-"+tag,["news.view","news.create","news.update"]);
  const publisherRole=await fixtureRole("ai-editor-"+tag,["news.view","news.update","news.publish"]);
  const [writer,noEdit,manual,publisher,disabled]=await Promise.all([
    fixtureUser([role]),fixtureUser([noEditRole]),fixtureUser([manualRole]),fixtureUser([publisherRole]),fixtureUser([role],"inactive"),
  ]);
  const session=(u:typeof writer,interactive=true)=>({userId:u.user.id,ver:u.user.tokenVersion,interactive});
  const category=await prisma.newsCategory.create({data:{name:"AI provenance "+tag,slug:"ai-provenance-"+tag}});
  const initial=await newsService.create({title:"Manual "+tag,author:"Fixture writer",categoryId:String(category.id),
    content:"<p>Manual draft</p>",metaDescription:"Synthetic",thumbnailUrl:"https://example.test/cover.jpg",thumbnailAltText:"Synthetic cover"},writer.user.id);
  const id=initial.id;
  const preview0=await newsService.previewRevision(String(id),1);
  assert.deepEqual(preview0?.aiAssistance,[]);
  const requireAccess=(user:typeof writer,interactive=true)=>prisma.$transaction(tx=>requireGenerationAccess(tx,session(user,interactive),id,1));
  await requireAccess(writer);
  for(const user of [noEdit,manual,disabled])await assert.rejects(()=>requireAccess(user),{status:403});
  await assert.rejects(()=>requireAccess(writer,false),{status:403});
  const generation=await prisma.$transaction(tx=>beginAiGeneration(tx,session(writer),{
    newsId:id,baseVersion:1,provider:"fake",model:"fixture",templateVersion:"1",requestId:randomUUID(),
  }));
  assert.equal(generation.expiresAt.getTime()-generation.createdAt.getTime(),86400000);
  await prisma.newsAiGeneration.update({where:{id:generation.id},data:{outcome:"SUCCEEDED",suggestion:{marker:"PRIVATE-SUGGESTION-"+tag}}});
  await assert.rejects(()=>prisma.newsAiRevisionSource.create({data:{newsId:id,version:1,generationId:generation.id}}));
  const expired=await prisma.newsAiGeneration.create({data:{
    newsId:id,baseVersion:1,requesterId:writer.user.id,provider:"fake",model:"fixture",templateVersion:"1",requestId:randomUUID(),
    outcome:"SUCCEEDED",suggestion:{marker:"expired"},createdAt:new Date(Date.now()-20000),expiresAt:new Date(Date.now()-10000),
  }});
  await prisma.$transaction(tx=>expireUnusedAiSuggestions(tx));
  const expiredRow=await prisma.newsAiGeneration.findUniqueOrThrow({where:{id:expired.id}});
  assert.equal(expiredRow.outcome,"EXPIRED");assert.equal(expiredRow.suggestion,null);
  assert.equal(await newsService.findPublicById(String(id)),null);
  // Emulate #99's explicit apply. The private revision and origin are committed together.
  await prisma.$transaction(async tx=>{
    const r=await tx.newsRevision.findUniqueOrThrow({where:{newsId_version:{newsId:id,version:1}}});
    await tx.newsRevision.create({data:{newsId:id,version:2,authorUserId:writer.user.id,categoryId:r.categoryId,title:"AI assisted "+tag,
      author:r.author,content:r.content,metaDescription:r.metaDescription,thumbnailUrl:r.thumbnailUrl,thumbnailAltText:r.thumbnailAltText}});
    await assert.rejects(()=>recordAiAcceptance(tx,session(writer),id,expired.id,2),{status:409});
    await recordAiAcceptance(tx,session(writer),id,generation.id,2);
  });
  const working=await newsService.findById(String(id));assert.ok(working);
  const updated=await newsService.update(working,{expectedRevisionVersion:2,title:"Manually edited "+tag,metaDescription:"Verified bounded summary "+tag},manual.user.id);
  assert.equal(updated.revisionVersion,3);
  const correctedRevision=await prisma.newsRevision.findUniqueOrThrow({where:{newsId_version:{newsId:id,version:3}}});
  assert.equal(correctedRevision.excerpt,"Verified bounded summary "+tag);
  const accepted=await prisma.newsAiGeneration.findUniqueOrThrow({where:{id:generation.id}});
  await assert.rejects(()=>prisma.newsAiGeneration.update({where:{id:generation.id},data:{provider:"changed"}}));
  await assert.rejects(()=>prisma.newsAiRevisionSource.create({data:{newsId:id,version:1,generationId:generation.id}}));
  assert.equal(accepted.outcome,"ACCEPTED");assert.equal(accepted.suggestion,null);assert.equal(accepted.acceptedVersion,2);
  const history=await Promise.all([1,2,3].map(v=>newsService.previewRevision(String(id),v)));
  assert.deepEqual(history[0]?.aiAssistance,[]);
  for(const h of history.slice(1)){assert.equal(h?.aiAssistance?.[0]?.generationId,generation.id);assert.equal(h?.aiAssistance?.[0]?.acceptedVersion,2);assert.equal(JSON.stringify(h).includes("PRIVATE-SUGGESTION"),false);}
  assert.equal(await prisma.newsReviewDecision.count({where:{newsId:id}}),0);
  await newsService.review(id,3,"submit",session(manual));
  await assert.rejects(()=>newsService.review(id,3,"approve",session(writer)),{status:403});
  assert.equal(await newsService.findPublicById(String(id)),null);
  await assert.rejects(()=>newsService.review(id,3,"approve",session(publisher)),{status:409});
  await newsService.review(id,3,"approve",session(publisher),undefined,true);
  const audit=await newsService.history(String(id),{limit:20});
  assert.ok(audit?.data.some(event=>event.kind==="APPROVED" && event.aiAssistance?.[0]?.generationId===generation.id));
  const live=await newsService.findPublicById(String(id));assert.ok(live);
  const publicDto=toNewsDto(live);assert.equal(publicDto.title,"Manually edited "+tag);assert.ok(!("aiAssistance" in publicDto));
  const api=createApp().listen(0,"127.0.0.1");await new Promise<void>(r=>api.once("listening",r));
  t.after(async()=>{api.close();await prisma.$disconnect()});
  const base="http://127.0.0.1:"+(api.address() as AddressInfo).port;
  const privatePath=base+"/api/v1/admin/news/"+id+"/revisions/3/preview";
  assert.ok([401,403].includes((await fetch(privatePath)).status));
  const staff=await fetch(privatePath,{headers:{Authorization:"Bearer "+writer.token}});
  assert.equal(staff.status,200);assert.match(staff.headers.get("cache-control")??"",/no-store/);
  assert.equal((await staff.json() as any).data.aiAssistance[0].generationId,generation.id);
  const publicResponse=await fetch(base+"/api/v1/public/news/"+id);
  assert.equal(publicResponse.status,200);const publicJson=await publicResponse.text();
  assert.ok(!publicJson.includes(generation.id) && !publicJson.includes("aiAssistance") && !publicJson.includes("PRIVATE-SUGGESTION"));
  const listResponse=await fetch(base+"/api/v1/public/news?categoryId="+category.id);
  assert.equal(listResponse.status,200);
  const listJson=await listResponse.json() as any;
  const listed=listJson.data.find((row:any)=>row.id===String(id));
  assert.ok(listed);
  assert.equal(listed.excerpt,"Verified bounded summary "+tag);
  assert.equal(listed.aiDisclosure.label,"AI-assisted");
  assert.equal(listed.aiDisclosure.contributor,"NMDC AI Desk");
  for (const marker of ["_count", "content", "aiAssistance", generation.id]) {
    assert.ok(!Object.keys(listed).includes(marker));
    assert.ok(!JSON.stringify(listed).includes(generation.id));
  }
  const draft=await newsService.update(live,{expectedRevisionVersion:3,metaDescription:"Unapproved replacement "+tag},writer.user.id);
  assert.equal(draft.revisionVersion,4);
  const stillPublic=await (await fetch(base+"/api/v1/public/news?categoryId="+category.id)).json() as any;
  const current=stillPublic.data.find((row:any)=>row.id===String(id));
  assert.equal(current.excerpt,"Verified bounded summary "+tag);
  assert.equal(current.aiDisclosure.label,"AI-assisted");
});
