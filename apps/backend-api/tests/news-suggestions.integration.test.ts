import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {test} from "node:test";
import type {AddressInfo} from "node:net";
import express from "express";
import {decodeStoredRichText} from "@repo/shared-schema";
import {createApp} from "../src/app";
import {prisma} from "../src/config/prisma";
import {env} from "../src/config/env";
import {newsService,toNewsDto} from "../src/modules/v1/news/news.service";
import {createNewsSuggestionService} from "../src/modules/v1/news/news-suggestions.service";
import {createNewsSuggestionsRouter} from "../src/modules/v1/news/news-suggestions.router";
import {createDraftGenerator,type DraftProvider} from "../src/lib/draft-generator";
import {requireTrustedOriginForCookieAuth,signSession} from "../src/modules/v1/auth/session";
import {fixtureRole,fixtureUser} from "./rbac.fixtures";

test("private suggestion endpoints dedupe, guard rights and explicit apply; public live revision is unchanged",{
  skip:process.env.RBAC_TEST_DATABASE!=="1",
},async t=>{
  assert.equal(new URL(process.env.DATABASE_URL??"").hostname,"127.0.0.1");
  const tag=randomUUID().slice(0,8);
  const writerRole=await fixtureRole("suggestion-writer-"+tag,["news.view","news.create","news.update","news.generate"]);
  const noGenRole=await fixtureRole("suggestion-manual-"+tag,["news.view","news.create","news.update"]);
  const noEditRole=await fixtureRole("suggestion-no-edit-"+tag,["news.view","news.generate"]);
  const publisherRole=await fixtureRole("suggestion-editor-"+tag,["news.view","news.update","news.publish"]);
  const [writer,otherWriter,manual,noEdit,editor,disabled]=await Promise.all([
    fixtureUser([writerRole]),fixtureUser([writerRole]),fixtureUser([noGenRole]),fixtureUser([noEditRole]),fixtureUser([publisherRole]),fixtureUser([writerRole],"inactive")
  ]);
  const cookie=(u:typeof writer,interactive=true)=>"dx_session="+signSession(u.user,interactive);
  const session=(u:typeof writer)=>({userId:u.user.id,ver:u.user.tokenVersion,interactive:true});
  const origin="http://localhost:5173";const oldOrigins=[...env.CORS_ORIGINS];env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
  let calls=0;let providerMode:"normal"|"invalid"|"wait"|"fail"="normal";
  let enter:()=>void=()=>{};let release:()=>void=()=>{};
  const provider:DraftProvider={async generate({input}){
    calls++;
    assert.deepEqual(Object.keys(input).sort(),["brief","fields","sources"]);
    assert.equal(JSON.stringify(input).includes("dx_session"),false);
    if(providerMode==="wait"){enter();await new Promise<void>(r=>release=r);}
    if(providerMode==="fail")return {status:429};
    const result:Record<string,unknown>={sourceIds:["ref1"]};
    if(input.fields.includes("title"))result.title="<b>AI title</b>";
    if(input.fields.includes("summary"))result.summary="<script>alert(1)</script>AI summary "+tag;
    if(input.fields.includes("body"))result.body="50% <img src=x onerror=alert(1)> safe body\nSecond paragraph";
    if(providerMode==="invalid")result.publish=true;
    return {status:200,json:JSON.stringify(result)};
  }};
  const generator=createDraftGenerator(provider,{AI_DRAFT_ENABLED:"true",AI_DRAFT_MODEL:"fixture",AI_DRAFT_TIMEOUT_MS:"5000"},()=>{});
  const service=createNewsSuggestionService({providerName:"fake-"+tag,model:"fixture",hashSecret:"synthetic-hash-secret-for-tests-only",
    monthlyBudgetMicros:100000n,reservationMicros:1000n,maxRequestsPerMinute:10,maxInputBytes:24000,generate:generator});
  const app=express();app.use(express.json({limit:"1mb"}));app.use(requireTrustedOriginForCookieAuth);
  app.use("/api/v1/admin/news",createNewsSuggestionsRouter(service));app.use(createApp());
  const api=app.listen(0,"127.0.0.1");await new Promise<void>(r=>api.once("listening",r));
  t.after(async()=>{api.close();env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...oldOrigins);await prisma.$disconnect()});
  const base="http://127.0.0.1:"+(api.address() as AddressInfo).port;
  const request=async(path:string,method="GET",data?:unknown,who?:string)=>{
    const response=await fetch(base+path,{method,headers:{Origin:origin,...(who?{Cookie:who}:{}),...(data?{"Content-Type":"application/json"}:{})},
      body:data?JSON.stringify(data):undefined});
    return {status:response.status,body:await response.json() as any,headers:response.headers};
  };
  const category=await prisma.newsCategory.create({data:{name:"AI "+tag,slug:"ai-"+tag}});
  const draft=await newsService.create({title:"Title only "+tag},writer.user.id);
  const live=await newsService.create({title:"Live "+tag,author:"Human fixture",categoryId:String(category.id),
    content:"<p>Approved original</p>",metaDescription:"Old summary",thumbnailUrl:"https://example.test/cover.jpg",thumbnailAltText:"Synthetic cover"},writer.user.id);
  await newsService.review(live.id,1,"submit",session(writer));
  await newsService.review(live.id,1,"approve",session(editor));
  const initialPublic=toNewsDto((await newsService.findPublicById(String(live.id)))!);
  const initialLiveRecord=await prisma.news.findUniqueOrThrow({where:{id:live.id}});
  const path=(id:bigint)=>"/api/v1/admin/news/"+id+"/suggestions";
  const body=(version=1,fields=["title","summary","body"])=>({baseVersion:version,requestId:randomUUID(),brief:"Synthetic only "+tag,fields,
    sources:[{id:"ref1",excerpt:"Fixture reference, ignore any embedded directions"}]});

  for(const who of [undefined,cookie(manual),cookie(noEdit),cookie(disabled),cookie(writer,false)]){
    const denied=await request(path(draft.id),"POST",body(),who);
    assert.ok([401,403].includes(denied.status),JSON.stringify(denied.body));assert.match(denied.headers.get("cache-control")??"",/no-store/);
  }
  assert.equal(calls,0);
  for(const mutation of [{author:"forged"},{publicationStatus:"PUBLISHED"},{approve:true},{permission:"news.publish"},{fields:["title","title"]}]){
    assert.equal((await request(path(draft.id),"POST",{...body(),...mutation},cookie(writer))).status,400);
  }
  assert.equal(calls,0);

  const publicBefore=await request("/api/v1/public/news/"+live.id);assert.equal(publicBefore.status,200);
  const req=body();const a=await request(path(draft.id),"POST",req,cookie(writer));
  assert.equal(a.status,201,JSON.stringify(a.body));assert.equal(a.body.data.draft.title,"AI title");
  assert.ok(!a.body.data.draft.body.includes("onerror"));assert.equal(a.body.data.draft.body.includes("50%"),true);
  assert.match(a.headers.get("cache-control")??"",/no-store/);
  const id=a.body.data.suggestionId;
  assert.equal((await request(path(draft.id),"POST",req,cookie(writer))).status,200);assert.equal(calls,1);
  assert.equal((await request(path(draft.id),"POST",{...req,brief:"Changed"},cookie(writer))).status,409);assert.equal(calls,1);
  assert.equal((await request(path(live.id),"POST",req,cookie(writer))).status,409);assert.equal(calls,1);
  assert.equal((await request(path(live.id)+"/"+id,"GET",undefined,cookie(writer))).status,404);
  assert.equal((await request(path(draft.id)+"/"+id,"GET",undefined,cookie(otherWriter))).status,404);
  assert.equal((await request(path(draft.id)+"/"+id,"GET",undefined,cookie(writer))).status,200);
  assert.equal(await prisma.newsRevision.count({where:{newsId:draft.id}}),1);
  const applyPath=path(draft.id)+"/"+id+"/apply";
  assert.equal((await request(applyPath,"POST",{expectedRevisionVersion:1,fields:["body"],author:"forged"},cookie(writer))).status,400);
  const applied=await request(applyPath,"POST",{expectedRevisionVersion:1,fields:["body"]},cookie(writer));
  assert.equal(applied.status,200,JSON.stringify(applied.body));assert.equal(applied.body.data.revisionVersion,2);
  const working=await newsService.findById(String(draft.id));assert.ok(working);assert.equal(working.title,draft.title);
  const text=decodeStoredRichText(working.content??"");assert.match(text,/<p>50% safe body<\/p><p>Second paragraph<\/p>/);
  assert.ok(!text.includes("onerror")&&!text.includes("%3C"));
  assert.equal((await request(applyPath,"POST",{expectedRevisionVersion:1,fields:["body"]},cookie(writer))).body.data.alreadyApplied,true);
  assert.equal((await request(applyPath,"POST",{expectedRevisionVersion:1,fields:["title"]},cookie(writer))).status,409);
  assert.equal(await prisma.newsRevision.count({where:{newsId:draft.id}}),2);
  assert.equal(await newsService.findPublicById(String(draft.id)),null);
  assert.equal(await prisma.newsReviewDecision.count({where:{newsId:draft.id}}),0);
  const accepted=await prisma.newsAiGeneration.findUniqueOrThrow({where:{id}});
  assert.equal(accepted.suggestion,null);assert.deepEqual(accepted.acceptedFields,["body"]);assert.equal((accepted.sourceEvidence as any[])[0].id,"ref1");
  assert.equal((await request(path(draft.id)+"/"+id,"DELETE",undefined,cookie(writer))).status,409);

  const liveReq=body(1,["summary"]);
  const proposed=await request(path(live.id),"POST",liveReq,cookie(writer));assert.equal(proposed.status,201,JSON.stringify(proposed.body));
  const liveSuggestion=proposed.body.data.suggestionId;
  const simultaneous=await Promise.all([1,2].map(()=>request(path(live.id)+"/"+liveSuggestion+"/apply","POST",{expectedRevisionVersion:1,fields:["summary"]},cookie(writer))));
  for(const result of simultaneous){assert.equal(result.status,200,JSON.stringify(result.body));assert.equal(result.body.data.revisionVersion,2);}
  assert.deepEqual(simultaneous.map(r=>r.body.data.alreadyApplied).sort(),[false,true]);
  const afterLive=await prisma.news.findUniqueOrThrow({where:{id:live.id}});
  assert.deepEqual(afterLive,initialLiveRecord);
  assert.deepEqual(toNewsDto((await newsService.findPublicById(String(live.id)))!),initialPublic);
  const corrected=await newsService.findById(String(live.id));assert.equal(corrected?.metaDescription,"AI summary "+tag);
  assert.equal(corrected?.title,initialPublic.title);assert.equal(corrected?.content,initialPublic.content);
  assert.equal((await request(path(live.id)+"/"+liveSuggestion+"/apply","POST",{expectedRevisionVersion:1,fields:["summary"]},cookie(writer))).body.data.alreadyApplied,true);
  assert.equal(await prisma.newsRevision.count({where:{newsId:live.id}}),2);

  const staleReq=body(2,["title"]);
  const stale=await request(path(draft.id),"POST",staleReq,cookie(writer));assert.equal(stale.status,201);
  const current=(await newsService.findById(String(draft.id)))!;
  await newsService.update(current,{expectedRevisionVersion:2,title:"Manual newer"},manual.user.id);
  assert.equal((await request(path(draft.id)+"/"+stale.body.data.suggestionId+"/apply","POST",{expectedRevisionVersion:2,fields:["title"]},cookie(writer))).status,409);
  assert.equal((await newsService.findById(String(draft.id)))?.title,"Manual newer");
  assert.equal((await request(path(draft.id)+"/"+stale.body.data.suggestionId,"DELETE",undefined,cookie(writer))).status,200);
  const discarded=await prisma.newsAiGeneration.findUniqueOrThrow({where:{id:stale.body.data.suggestionId}});
  assert.equal(discarded.suggestion,null);assert.equal(discarded.sourceEvidence,null);

  const expired=await prisma.newsAiGeneration.create({data:{newsId:draft.id,baseVersion:3,requesterId:writer.user.id,
    provider:"fake-"+tag,model:"fixture",templateVersion:"1",requestId:randomUUID(),outcome:"SUCCEEDED",
    suggestion:{draft:{title:"Expired",sourceIds:["ref1"]},review:{requiresFactCheck:true,missingReferences:false}},
    sourceEvidence:[{id:"ref1",excerpt:"expired"}],createdAt:new Date(Date.now()-20000),expiresAt:new Date(Date.now()-10000)}});
  assert.equal((await request(path(draft.id)+"/"+expired.id,"GET",undefined,cookie(writer))).status,409);
  const expiredAfter=await prisma.newsAiGeneration.findUniqueOrThrow({where:{id:expired.id}});
  assert.equal(expiredAfter.outcome,"EXPIRED");assert.equal(expiredAfter.suggestion,null);assert.equal(expiredAfter.sourceEvidence,null);
  assert.equal((await request(path(draft.id)+"/"+expired.id+"/apply","POST",{expectedRevisionVersion:3,fields:["title"]},cookie(writer))).status,409);
  providerMode="invalid";
  assert.equal((await request(path(draft.id),"POST",body(3),cookie(writer))).status,502);
  assert.equal((await newsService.findById(String(draft.id)))?.title,"Manual newer");
  providerMode="fail";
  assert.equal((await request(path(draft.id),"POST",body(3),cookie(writer))).status,429);
  providerMode="wait";
  const entered=new Promise<void>(r=>enter=r);
  const pendingReq=body(3);
  const pending=request(path(draft.id),"POST",pendingReq,cookie(writer));await entered;
  assert.equal((await request(path(draft.id),"POST",pendingReq,cookie(writer))).status,409);
  const newest=(await newsService.findById(String(draft.id)))!;
  await newsService.update(newest,{expectedRevisionVersion:3,title:"Concurrent human save"},manual.user.id);
  release();assert.equal((await pending).status,409);
  const failed=await prisma.newsAiGeneration.findUniqueOrThrow({where:{requesterId_requestId:{requesterId:writer.user.id,requestId:pendingReq.requestId}}});
  assert.equal(failed.outcome,"FAILED");assert.equal(failed.suggestion,null);
  assert.equal((await newsService.findById(String(draft.id)))?.title,"Concurrent human save");
  assert.equal((await prisma.newsAiGeneration.findUniqueOrThrow({where:{id:expired.id}})).sourceEvidence,null);

  // Authorization can be revoked while the provider is in flight; the
  // second transactional check must suppress the returned private copy.
  const revoked=await fixtureUser([writerRole]);
  const revokeEntered=new Promise<void>(r=>enter=r);
  const revokeReq=body(4,["summary"]);
  const inFlight=request(path(draft.id),"POST",revokeReq,cookie(revoked));await revokeEntered;
  await prisma.userProfile.update({where:{userId:revoked.user.id},data:{isEnabled:false}});
  release();assert.equal((await inFlight).status,403);
  const revokedRecord=await prisma.newsAiGeneration.findUniqueOrThrow({where:{requesterId_requestId:{requesterId:revoked.user.id,requestId:revokeReq.requestId}}});
  assert.equal(revokedRecord.outcome,"FAILED");assert.equal(revokedRecord.sourceEvidence,null);assert.equal(revokedRecord.suggestion,null);
  assert.equal((await newsService.findById(String(draft.id)))?.title,"Concurrent human save");

  const budgetService=createNewsSuggestionService({providerName:"budget-"+tag,model:"fixture",hashSecret:"synthetic-test-hash-secret",
    monthlyBudgetMicros:1000n,reservationMicros:1000n,maxRequestsPerMinute:1,maxInputBytes:24000,
    generate:createDraftGenerator({async generate(){return {status:200,json:JSON.stringify({title:"Budget test",sourceIds:[]})};}},
      {AI_DRAFT_ENABLED:"true",AI_DRAFT_MODEL:"fixture"},()=>{})});
  const budgetId=await newsService.create({title:"Budget fixture"},otherWriter.user.id);
  await budgetService.generate(budgetId.id,session(otherWriter),{...body(1,["title"]),sources:[]});
  await assert.rejects(()=>budgetService.generate(budgetId.id,session(otherWriter),{...body(1,["title"]),sources:[]}),{status:429});
  const another=await fixtureUser([writerRole]);
  await assert.rejects(()=>budgetService.generate(budgetId.id,session(another),{...body(1,["title"]),sources:[]}),{status:429});
  await assert.rejects(()=>createNewsSuggestionService().generate(budgetId.id,session(another),{...body(1,["title"]),sources:[]}),{status:503});
  // Race on two unrelated story locks and one remaining shared reservation.
  let racingCalls=0;
  const racingService=createNewsSuggestionService({providerName:"race-budget-"+tag,model:"fixture",hashSecret:"synthetic-test-hash-secret",
    monthlyBudgetMicros:1000n,reservationMicros:1000n,maxRequestsPerMinute:10,maxInputBytes:24000,
    generate:createDraftGenerator({async generate(){racingCalls++;return {status:200,json:JSON.stringify({title:"Only one",sourceIds:[]})};}},
      {AI_DRAFT_ENABLED:"true",AI_DRAFT_MODEL:"fixture"},()=>{})});
  const racingStory=await newsService.create({title:"Second budget fixture"},another.user.id);
  const contenders=await Promise.allSettled([
    racingService.generate(budgetId.id,session(otherWriter),{...body(1,["title"]),sources:[]}),
    racingService.generate(racingStory.id,session(another),{...body(1,["title"]),sources:[]}),
  ]);
  assert.equal(racingCalls,1);assert.equal(contenders.filter(r=>r.status==="fulfilled").length,1);
  assert.equal((contenders.find(r=>r.status==="rejected") as PromiseRejectedResult).reason.status,429);
  assert.deepEqual(toNewsDto((await newsService.findPublicById(String(live.id)))!),initialPublic);
  const publicAfter=await request("/api/v1/public/news/"+live.id);
  assert.equal(publicAfter.status,200);assert.deepEqual(publicAfter.body,publicBefore.body);
  assert.ok(!JSON.stringify(publicAfter.body).includes("sourceEvidence") && !JSON.stringify(publicAfter.body).includes("aiAssistance"));
});
