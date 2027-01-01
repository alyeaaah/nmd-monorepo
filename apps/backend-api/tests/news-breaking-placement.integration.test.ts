import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { setBreakingPlacementSchema, clearBreakingPlacementSchema } from "@repo/shared-schema";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import { signSession } from "../src/modules/v1/auth/session";
import { readPublicBreakingPlacement } from "../src/modules/v1/news/news-breaking.service";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

test("breaking placement validates label, interval and exact revision of placement", () => {
  const good = { newsId:"42",label:"Breaking",startsAt:"2030-01-01T00:00:00.000Z",expiresAt:"2030-01-01T01:00:00.000Z",expectedVersion:0 };
  assert.equal(setBreakingPlacementSchema.safeParse(good).success,true);
  for (const patch of [
    {label:"  "},{label:"a\nb"},{label:"x".repeat(81)},{newsId:"fake"},{expectedVersion:-1},{expectedVersion:1.5},
    {expiresAt:good.startsAt},{startsAt:good.expiresAt},{startsAt:"2030-01-01T00:00:00+01:00"},
    {expiresAt:"invalid"},{unknown:"x"},
  ]) assert.equal(setBreakingPlacementSchema.safeParse({...good,...patch}).success,false,JSON.stringify(patch));
  assert.equal(clearBreakingPlacementSchema.safeParse({expectedVersion:0}).success,true);
});

test("breaking placement enforces exact boundaries, read visibility, human permission, conflict and expiry without caching", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async t => {
  const db=new URL(process.env.DATABASE_URL!);
  assert.equal(db.hostname,"127.0.0.1");
  assert.match(db.pathname,/^\/(?:issue78_[a-z0-9_]+|catalog67_[a-f0-9]{10}_suite)$/);
  const origin="http://localhost:5173", oldOrigins=[...env.CORS_ORIGINS];
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
  const api=createApp().listen(0,"127.0.0.1");
  await new Promise<void>(resolve=>api.once("listening",resolve));
  const base="http://127.0.0.1:"+(api.address() as AddressInfo).port;
  t.after(async()=>{ api.close(); env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...oldOrigins);await prisma.$disconnect();});
  const tag=randomUUID().slice(0,8);
  const editorRole=await fixtureRole("breaking-editor-"+tag,["news.view","news.create","news.update","news.publish"]);
  const writerRole=await fixtureRole("breaking-writer-"+tag,["news.view","news.create","news.update"]);
  const editor=await fixtureUser([editorRole]), writer=await fixtureUser([writerRole]);
  const cookie=(user: typeof editor.user,interactive=true)=>"dx_session="+signSession(user,interactive);
  const editorCookie=cookie(editor.user), writerCookie=cookie(writer.user);
  const admin="/api/v1/admin/news", publicPath="/api/v1/public/news/breaking", breaking=admin+"/breaking";
  const request=async(path:string,method="GET",data?:unknown,auth?:string,etag?:string)=>{
    const res=await fetch(base+path,{method,headers:{Origin:origin,...(data?{"Content-Type":"application/json"}:{}),...(auth?{Cookie:auth}:{}),...(etag?{"If-None-Match":etag}:{})},body:data?JSON.stringify(data):undefined});
    const raw=await res.text();let body:any;try{body=JSON.parse(raw)}catch{body=raw}
    return {status:res.status,body,headers:res.headers};
  };
  const category=await prisma.newsCategory.create({data:{name:"Breaking "+tag,slug:"breaking-"+tag}});
  const create=async(label:string,publish:boolean)=>{
    const created=await request(admin,"POST",{title:label,author:"Synthetic reporter",categoryId:String(category.id),thumbnailUrl:"https://example.invalid/news.jpg",thumbnailAltText:"Synthetic photo",content:"<p>Approved synthetic body</p>"},writerCookie);
    assert.equal(created.status,201,JSON.stringify(created.body));
    const newsId=String(created.body.data.id);
    if(publish){
      assert.equal((await request(admin+"/"+newsId+"/submit","POST",{newsId,version:1},writerCookie)).status,200);
      assert.equal((await request(admin+"/"+newsId+"/approve","POST",{newsId,version:1},editorCookie)).status,200);
    }
    return newsId;
  };
  const one=await create("Live title "+tag,true), two=await create("Replacement "+tag,true), draft=await create("Private draft "+tag,false);
  const now=async()=>{ const [{ at }]=await prisma.$queryRaw<{at:number}[]>`SELECT (extract(epoch FROM clock_timestamp()) * 1000)::double precision AS at`;return new Date(at); };
  const time=await now(); assert.ok(Math.abs(time.getTime()-Date.now())<10000,"DB epoch and JS clock agree even in non-UTC session");
  const start=new Date(time.getTime()+60000), expiry=new Date(time.getTime()+120000);
  const state=async()=>{const r=await request(breaking,"GET",undefined,editorCookie);assert.equal(r.status,200);return r.body.data;};
  const initialVersion=(await state()).version;
  assert.equal((await request(publicPath)).body.data,null);
  const input={newsId:one,label:"Breaking story",startsAt:start.toISOString(),expiresAt:expiry.toISOString(),expectedVersion:initialVersion};
  assert.equal((await request(breaking,"PUT",input,writerCookie)).status,403);
  assert.equal((await request(breaking,"PUT",input,cookie(editor.user,false))).status,403);
  assert.equal((await request(breaking,"PUT",input)).status,401);
  assert.equal((await request(breaking,"PUT",{...input,newsId:draft},editorCookie)).status,409);
  assert.equal((await request(breaking,"PUT",{...input,expiresAt:input.startsAt},editorCookie)).status,400);
  const queued=await request(breaking,"PUT",input,editorCookie);
  assert.equal(queued.status,200,JSON.stringify(queued.body));assert.equal(queued.body.data.version,initialVersion+1);
  assert.equal(queued.body.data.placement.startsAt,input.startsAt);
  assert.equal(queued.body.data.placement.expiresAt,input.expiresAt);
  assert.equal((await request(publicPath)).body.data,null);
  assert.equal(await readPublicBreakingPlacement(new Date(start.getTime()-1)),null);
  assert.equal((await readPublicBreakingPlacement(start))?.newsId,one);
  assert.equal((await readPublicBreakingPlacement(start))?.startsAt,input.startsAt);
  assert.equal((await readPublicBreakingPlacement(start))?.expiresAt,input.expiresAt);
  assert.equal((await readPublicBreakingPlacement(new Date(expiry.getTime()-1)))?.newsId,one);
  assert.equal(await readPublicBreakingPlacement(expiry),null);
  assert.equal(await readPublicBreakingPlacement(new Date(expiry.getTime()+1)),null);
  const privateTitle="Unapproved working title";
  assert.equal((await request(admin+"/"+one,"PATCH",{expectedRevisionVersion:1,title:privateTitle},writerCookie)).status,200);
  assert.equal((await readPublicBreakingPlacement(start))?.title,"Live title "+tag);
  assert.equal(JSON.stringify(await readPublicBreakingPlacement(start)).includes(privateTitle),false);

  // Exactly one competing replacement succeeds; the other must not overwrite it.
  const v=(await state()).version;
  const replacements=await Promise.all([
    request(breaking,"PUT",{...input,newsId:two,label:"Replacement A",expectedVersion:v},editorCookie),
    request(breaking,"PUT",{...input,newsId:two,label:"Replacement B",expectedVersion:v},editorCookie),
  ]);
  assert.deepEqual(replacements.map(x=>x.status).sort(),[200,409]);
  assert.equal((await state()).version,v+1);
  assert.equal((await readPublicBreakingPlacement(start))?.newsId,two);
  assert.equal((await request(breaking+"/clear","POST",{expectedVersion:v},editorCookie)).status,409);
  assert.equal((await request(breaking+"/clear","POST",{expectedVersion:v+1},writerCookie)).status,403);
  assert.equal((await request(breaking+"/clear","POST",{expectedVersion:v+1},editorCookie)).status,200);
  assert.equal((await state()).placement,null);

  // Read now over HTTP through the normal endpoint; repeat after expiry with
  // old ETag to prove no-store and no warm-cache stale result.
  const instant=await now(), due=new Date(instant.getTime()+2400);
  const live={newsId:two,label:"Active",startsAt:new Date(instant.getTime()-100).toISOString(),expiresAt:due.toISOString(),expectedVersion:(await state()).version};
  assert.equal((await request(breaking,"PUT",live,editorCookie)).status,200);
  const warm=await request(publicPath);
  assert.equal(warm.status,200);assert.equal(warm.body.data.newsId,two);
  for(const header of ["cache-control","cdn-cache-control","vercel-cdn-cache-control"]) assert.match(warm.headers.get(header)??"",/no-store/);
  const etag=warm.headers.get("etag")??undefined;
  while((await now())<due) await sleep(25);
  const expired=await request(publicPath,"GET",undefined,undefined,etag);
  assert.equal(expired.status,200);assert.equal(expired.body.data,null);
  assert.equal((await request(publicPath)).body.data,null);

  const later=await now();
  assert.equal((await request(breaking,"PUT",{newsId:two,label:"Before withdrawal",startsAt:later.toISOString(),expiresAt:new Date(later.getTime()+60000).toISOString(),expectedVersion:(await state()).version},editorCookie)).status,200);
  assert.equal((await request(publicPath)).body.data.newsId,two);
  const withdraw=await request(admin+"/"+two+"/withdraw","POST",{newsId:two,expectedRevisionVersion:1,expectedLiveRevisionVersion:1},editorCookie);
  assert.equal(withdraw.status,200,JSON.stringify(withdraw.body));
  assert.equal((await state()).placement,null);
  assert.equal((await request(publicPath)).body.data,null);
  assert.equal((await request(breaking,"PUT",{...input,newsId:two,expectedVersion:(await state()).version},editorCookie)).status,409);
});
