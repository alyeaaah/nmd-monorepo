import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import bcrypt from "bcryptjs";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

test("explicit human withdrawal guards both versions, clears selected lead and republishes only through review", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async t => {
  assert.equal(new URL(process.env.DATABASE_URL ?? "").hostname,"127.0.0.1");
  const origin="http://localhost:5173", oldOrigins=[...env.CORS_ORIGINS], oldUrl=env.PUBLIC_SITE_URL, oldSecret=env.REVALIDATE_SECRET;
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
  const refreshes:{liveVersion:number|null,lead:string|null}[]=[];
  let trackedId:bigint|undefined, failRefresh=false;
  const cache=createServer(async(req,res)=>{
    assert.equal(req.url,"/api/revalidate");
    assert.equal(req.headers["x-revalidate-secret"],"synthetic-withdrawal-test-secret-fixture-only");
    const chunks=[];for await(const c of req) chunks.push(c);
    assert.deepEqual(JSON.parse(Buffer.concat(chunks).toString()),{tags:["news"]});
    const row=trackedId?await prisma.news.findUniqueOrThrow({where:{id:trackedId}}):null;
    const lead=await prisma.homepageLead.findUnique({where:{id:1}});
    refreshes.push({liveVersion:row?.liveRevisionVersion??null,lead:lead?String(lead.newsId):null});
    res.writeHead(failRefresh?503:200).end();
  }).listen(0,"127.0.0.1");
  await new Promise<void>(resolve=>cache.once("listening",resolve));
  env.PUBLIC_SITE_URL=`http://127.0.0.1:${(cache.address() as AddressInfo).port}`;
  env.REVALIDATE_SECRET="synthetic-withdrawal-test-secret-fixture-only";
  const api=createApp().listen(0,"127.0.0.1");
  await new Promise<void>(resolve=>api.once("listening",resolve));
  t.after(async()=>{api.close();cache.close();env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...oldOrigins);env.PUBLIC_SITE_URL=oldUrl;env.REVALIDATE_SECRET=oldSecret;await prisma.$disconnect()});
  const base=`http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  const request=async(path:string,method="GET",data?:unknown,cookie?:string,bearer?:string)=>{
    const res=await fetch(base+path,{method,headers:{Origin:origin,...(data?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{}),...(bearer?{Authorization:"Bearer "+bearer}:{})},body:data?JSON.stringify(data):undefined});
    const raw=await res.text();let body:any;try{body=JSON.parse(raw)}catch{body=raw}
    return {status:res.status,body,headers:res.headers};
  };
  const waitRefresh=async(count:number,liveVersion:number|null,lead:string|null)=>{
    for(let i=0;i<100&&refreshes.length<count;i++) await sleep(20);
    assert.equal(refreshes.length,count);assert.deepEqual(refreshes[count-1],{liveVersion,lead});
  };
  await prisma.homepageLead.deleteMany({});
  const suffix=randomUUID().slice(0,8);
  const writerRole=await fixtureRole("withdraw-writer-"+suffix,["news.view","news.create","news.update"]);
  const editorRole=await fixtureRole("withdraw-editor-"+suffix,["news.view","news.update","news.publish"]);
  const [writer,editor,revoked]=await Promise.all([fixtureUser([writerRole]),fixtureUser([editorRole]),fixtureUser([editorRole])]);
  const password="synthetic-withdrawal-test1",hash=await bcrypt.hash(password,4);
  async function login(user:typeof writer.user){
    await prisma.user.update({where:{id:user.id},data:{passwordHash:hash,emailVerifiedAt:new Date()}});
    const r=await request("/api/v1/auth/login","POST",{email:user.email,password});assert.equal(r.status,200,JSON.stringify(r.body));
    return r.headers.getSetCookie().find(c=>c.startsWith("dx_session="))!.split(";")[0];
  }
  const reporter=await login(writer.user), publisher=await login(editor.user), revokedCookie=await login(revoked.user);
  await prisma.userProfile.update({where:{userId:revoked.user.id},data:{isEnabled:false}});
  const category=await prisma.newsCategory.create({data:{name:"Withdrawal "+suffix,slug:"withdrawal-"+suffix}});
  const stories="/api/v1/admin/news", pub="/api/v1/public/news";
  const title="Withdrawal control "+suffix, summary="Withdrawal public summary "+suffix;
  const created=await request(stories,"POST",{title,author:"Synthetic author",categoryId:String(category.id),thumbnailUrl:"https://example.test/photo.jpg",thumbnailAltText:"Synthetic photo",thumbnailCredit:"Original photo credit",content:"<p>Original published body</p>",metaDescription:summary},reporter);
  assert.equal(created.status,201,JSON.stringify(created.body));
  const id=created.body.data.id as string,path=stories+"/"+id;
  trackedId=BigInt(id);
  const review=(action:string,version:number,cookie=publisher)=>request(path+"/"+action,"POST",{newsId:id,version},cookie);
  assert.equal((await review("submit",1,reporter)).status,200);
  assert.equal((await review("approve",1)).status,200);
  await waitRefresh(1,1,null);
  const initial=(await request(pub+"/"+id)).body.data;
  const slugPath=pub+"/slug/"+encodeURIComponent(initial.slug);
  assert.equal((await request(stories+"/lead","POST",{newsId:id},publisher)).status,200);
  await waitRefresh(2,1,id);
  assert.equal((await request(pub+"/lead")).body.data.id,id);
  const correctionNote="Proposed material correction "+suffix;
  const pending=await request(path,"PATCH",{expectedRevisionVersion:1,title:"Pending "+suffix,content:"<p>Saved working draft</p>",metaDescription:"Pending summary",thumbnailAltText:"Pending cover description",thumbnailCredit:"Pending photo credit",materialCorrection:true,correctionNote},reporter);
  assert.equal(pending.status,200);assert.equal(pending.body.data.revisionVersion,2);assert.equal(pending.body.data.publicationStatus,"PUBLISHED");
  assert.equal((await review("submit",2,reporter)).status,200);
  const revisionsBefore=await prisma.newsRevision.findMany({where:{newsId:BigInt(id)},orderBy:{version:"asc"}});
  const historyBefore=await prisma.newsPublicationEvent.findMany({where:{newsId:BigInt(id)},orderBy:{id:"asc"}});
  const target={newsId:id,expectedRevisionVersion:2,expectedLiveRevisionVersion:1};
  for(const method of ["PUT","PATCH"]){
    for(const body of [{publicationStatus:"DRAFT",expectedRevisionVersion:2},{publicationStatus:"DRAFT",expectedRevisionVersion:2,title:"Attempted hidden change"}]){
      assert.equal((await request(path,method,body,publisher)).status,403);
      assert.equal((await request(path,method,body,reporter)).status,403);
    }
  }
  assert.equal((await request(path+"/withdraw","POST",target)).status,401);
  assert.equal((await request(path+"/withdraw","POST",target,reporter)).status,403);
  assert.equal((await request(path+"/withdraw","POST",target,undefined,editor.token)).status,403);
  assert.ok([401,403].includes((await request(path+"/withdraw","POST",target,revokedCookie)).status));
  for(const bad of [{...target,expectedRevisionVersion:1},{...target,expectedLiveRevisionVersion:2},{...target,newsId:"999999999"}]){
    assert.equal((await request(path+"/withdraw","POST",bad,publisher)).status,409);
  }
  for(const bad of [{...target,expectedLiveRevisionVersion:undefined},{...target,expectedLiveRevisionVersion:0},{...target,actorId:writer.user.id},{...target,title:"Attempted edit"}]){
    assert.equal((await request(path+"/withdraw","POST",bad,publisher)).status,400);
  }
  await sleep(50);assert.equal(refreshes.length,2);
  assert.deepEqual(await prisma.newsRevision.findMany({where:{newsId:BigInt(id)},orderBy:{version:"asc"}}),revisionsBefore);
  assert.deepEqual(await prisma.newsPublicationEvent.findMany({where:{newsId:BigInt(id)},orderBy:{id:"asc"}}),historyBefore);
  assert.deepEqual((await request(slugPath)).body.data,initial);
  assert.equal((await request(pub+"/lead")).body.data.id,id);
  const race=await Promise.all([request(path+"/withdraw","POST",target,publisher),request(path+"/withdraw","POST",target,publisher)]);
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  const succeeded=race.find(r=>r.status===200)!;
  assert.equal(succeeded.body.publicCacheRefresh,"revalidated");
  const draft=succeeded.body.data;
  await waitRefresh(3,null,null);
  assert.equal(draft.publicationStatus,"DRAFT");assert.equal(draft.reviewState,"DRAFT");assert.equal(draft.revisionVersion,3);
  assert.equal(draft.id,id);assert.equal(draft.slug,initial.slug);assert.equal(draft.publishedAt,initial.publishedAt);
  assert.equal(draft.content,"<p>Saved working draft</p>");assert.equal(draft.correctionNote,correctionNote);assert.equal(draft.materialCorrection,true);
  assert.equal(draft.liveSnapshot,null);
  assert.equal(draft.thumbnailCredit,"Pending photo credit");assert.equal(draft.thumbnailAltText,"Pending cover description");
  assert.equal(initial.thumbnailCredit,"Original photo credit");
  const revisionsAfter=await prisma.newsRevision.findMany({where:{newsId:BigInt(id)},orderBy:{version:"asc"}});
  assert.deepEqual(revisionsAfter.slice(0,2),revisionsBefore);assert.equal(revisionsAfter.length,3);
  const withdraws=await prisma.newsPublicationEvent.findMany({where:{newsId:BigInt(id),kind:"WITHDRAWN"}});
  assert.equal(withdraws.length,1);assert.equal(withdraws[0].version,1);assert.equal(withdraws[0].actorId,editor.user.id);
  assert.equal((await request(pub+"/"+id)).status,404);
  assert.equal((await request(slugPath)).status,404);
  assert.equal((await request(pub+"?q="+encodeURIComponent(summary))).body.meta.total,0);
  assert.ok(!(await request(pub+"?categoryId="+category.id)).body.data.some((x:any)=>x.id===id));
  assert.equal((await request(pub+"/lead")).body.data,null);
  assert.equal(await prisma.homepageLead.findUnique({where:{id:1}}),null);
  assert.equal((await request(stories+"/lead","POST",{newsId:id},publisher)).status,409);
  assert.equal((await review("approve",2)).status,409);
  assert.equal((await review("approve",3)).status,409);
  assert.equal((await request(path+"/publish","POST",{},publisher)).status,403);
  assert.equal((await review("submit",3,reporter)).status,200);
  assert.equal((await review("approve",3,reporter)).status,403);
  assert.equal((await review("approve",3)).status,200);await waitRefresh(4,3,null);
  const republished=(await request(slugPath)).body.data;
  assert.equal(republished.id,id);assert.equal(republished.slug,initial.slug);assert.equal(republished.publishedAt,initial.publishedAt);
  assert.equal(republished.thumbnailCredit,draft.thumbnailCredit);assert.equal(republished.thumbnailAltText,draft.thumbnailAltText);
  assert.equal(republished.content,draft.content);assert.equal(republished.correctionNote,correctionNote);
  assert.deepEqual(republished.publishedCorrections,[{note:correctionNote,publishedAt:republished.updatedAt}]);
  assert.equal((await request(pub+"/lead")).body.data,null);
  assert.equal(await prisma.news.count({where:{id:BigInt(id)}}),1);
  assert.equal(await prisma.news.count({where:{slug:initial.slug}}),1);
  assert.equal((await request(pub+"?categoryId="+category.id)).body.data.filter((x:any)=>x.id===id).length,1);
  const republications=await prisma.newsPublicationEvent.findMany({where:{newsId:BigInt(id),kind:"REPUBLISHED"}});
  assert.equal(republications.length,1);assert.equal(republications[0].version,3);assert.equal(republications[0].actorId,editor.user.id);
  assert.equal((await request(path+"/withdraw","POST",target,publisher)).status,409);
  await sleep(50);assert.equal(refreshes.length,4);
  // A failed cache call must be distinguishable from the committed DB change.
  // It must not duplicate the event, roll the withdrawal back or say revalidated.
  failRefresh = true;
  const failedPurge = await request(path+"/withdraw","POST",{newsId:id,expectedRevisionVersion:3,expectedLiveRevisionVersion:3},publisher);
  assert.equal(failedPurge.status,200);
  assert.equal(failedPurge.body.publicCacheRefresh,"failed");
  await waitRefresh(5,null,null);
  assert.equal((await request(pub+"/"+id)).status,404);
  assert.equal(await prisma.newsPublicationEvent.count({where:{newsId:BigInt(id),kind:"WITHDRAWN",version:3}}),1);
  assert.equal((await request(path+"/withdraw","POST",{newsId:id,expectedRevisionVersion:3,expectedLiveRevisionVersion:3},publisher)).status,409);
  assert.equal(refreshes.length,5);
});
