import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { signSession } from "../src/modules/v1/auth/session";
import { newsService } from "../src/modules/v1/news/news.service";
import { sanitizeRichText } from "../src/lib/rich-text";
import { newsVideoDraftSchema, newsVideoPublishedSchema } from "@repo/shared-schema";

const valid = { contractVersion:1, provider:"youtube", videoId:"Example1234",
  poster:{url:"https://fixture.invalid/cover.jpg",altText:"Scene at a newsroom"},
  captionTrack:{language:"id",verified:true},transcript:"Transkrip laporan yang dapat dibaca." };
test("structured video accepts bounded native identifiers and rejects arbitrary providers, markup and insecure URLs",()=>{
  assert.ok(newsVideoPublishedSchema.safeParse(valid).success);
  assert.ok(newsVideoDraftSchema.safeParse({contractVersion:1,provider:"youtube"}).success);
  assert.equal(newsVideoPublishedSchema.safeParse({contractVersion:1,provider:"youtube"}).success,false);
  for(const patch of [{provider:"arbitrary"},{videoId:"https://example.invalid"},{videoId:"../bad-id"},
    {poster:{...valid.poster,url:"http://fixture.invalid/cover.jpg"}},
    {poster:{...valid.poster,url:"https://user:pass@fixture.invalid/cover.jpg"}},
    {poster:{...valid.poster,url:"https://fixture.invalid/cover.jpg#fragment"}},
    {captionTrack:{language:"id",verified:true,url:"https://evil.invalid/track.vtt"}},
    {embedHtml:'<iframe src="https://evil.invalid"></iframe>'},{contractVersion:2},
    {transcript:"\u0000hazard"},{transcript:"x".repeat(20001)}]){
    assert.equal(newsVideoDraftSchema.safeParse({...valid,...patch}).success,false,JSON.stringify(patch).slice(0,150));
  }
  assert.equal(newsVideoPublishedSchema.safeParse({...valid,captionTrack:{language:"id",verified:false}}).success,false);
  assert.doesNotMatch(sanitizeRichText('<iframe src="https://example.invalid"></iframe><video src="https://example.invalid/a"></video><script>alert(1)</script>'),/<(?:iframe|video|script)/i);
});

test("video is revisioned, requires exact verified poster and accessible metadata, and cannot leak staged edits",{
  skip:process.env.RBAC_TEST_DATABASE!=="1",
},async t=>{
  const db=new URL(process.env.DATABASE_URL!);assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/(?:issue91_[a-z0-9_]+|catalog67_[a-f0-9]{10}_suite)$/);
  const tag=randomUUID().slice(0,8),origin="http://localhost:5173";
  const [runtime]=await prisma.$queryRaw<{current_user:string;rolsuper:boolean;rolbypassrls:boolean}[]>`SELECT current_user,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user`;
  assert.deepEqual(runtime,{current_user:"app_role",rolsuper:false,rolbypassrls:false});
  const writer=await fixtureUser([await fixtureRole("video-writer-"+tag,["news.view","news.create","news.update"])]);
  const editor=await fixtureUser([await fixtureRole("video-editor-"+tag,["news.view","news.update","news.publish"])]);
  const category=await prisma.newsCategory.create({data:{name:"Video "+tag,slug:"video-"+tag,status:true}});
  const asset=await prisma.mediaAsset.create({data:{provider:"fixture",publicId:"video-"+tag,resourceType:"image",
    url:"https://video-"+tag+".invalid/cover.jpg",format:"jpg",byteSize:64,verified:true,verifiedBy:writer.user.id}});
  const oldOrigins=[...env.CORS_ORIGINS],priorSecret=env.REVALIDATE_SECRET;env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);env.REVALIDATE_SECRET=undefined;
  const api=createApp().listen(0,"127.0.0.1");await new Promise<void>(resolve=>api.once("listening",resolve));
  t.after(async()=>{api.close();env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...oldOrigins);env.REVALIDATE_SECRET=priorSecret;await prisma.$disconnect();});
  const base="http://127.0.0.1:"+(api.address() as AddressInfo).port+"/api/v1";
  const req=async(path:string,method="GET",body?:unknown,actor?:typeof writer.user)=>{
    const r=await fetch(base+path,{method,headers:{Origin:origin,...(body?{"Content-Type":"application/json"}:{}),...(actor?{Cookie:"dx_session="+signSession(actor,true)}:{})},body:body?JSON.stringify(body):undefined});
    return {status:r.status,body:await r.json() as any};
  };
  const admin="/admin/news",live="/public/news";
  const video={...valid,poster:{url:asset.url,altText:valid.poster.altText}};
  const payload={title:"Video fixture "+tag,author:"Synthetic writer",categoryId:String(category.id),thumbnailUrl:asset.url,
    thumbnailPublicId:asset.publicId,thumbnailAltText:video.poster.altText,content:"<p>Readable article fallback.</p>",metaDescription:"Video summary"};
  const create=(v:unknown,extra:object={})=>req(admin,"POST",{...payload,...extra,video:v},writer.user);
  const patch=(id:string,version:number,body:object)=>req(admin+"/"+id,"PATCH",{expectedRevisionVersion:version,...body},writer.user);
  const review=(id:string,version:number,action:"submit"|"approve")=>req(admin+"/"+id+"/"+action,"POST",{newsId:id,version},action==="submit"?writer.user:editor.user);
  const release=async(id:string,version:number)=>{for(const action of ["submit","approve"] as const){const r=await review(id,version,action);assert.equal(r.status,200,JSON.stringify(r.body));}};
  const read=(id:string)=>req(live+"/"+id);
  assert.equal((await create({...video,provider:"untrusted"})).status,400);
  assert.equal((await create({...video,embedHtml:"<iframe></iframe>"})).status,400);
  const created=await create({contractVersion:1,provider:"youtube"});assert.equal(created.status,201,JSON.stringify(created.body));
  const id=created.body.data.id as string;
  assert.equal((await read(id)).status,404);
  assert.equal((await review(id,1,"submit")).status,400);
  const bad=await patch(id,1,{video:{...video,captionTrack:{language:"id",verified:false}}});assert.equal(bad.status,200);
  assert.equal((await review(id,2,"submit")).status,400);
  const mismatch=await patch(id,2,{video:{...video,poster:{...video.poster,altText:"Wrong poster"}}});
  assert.equal(mismatch.status,200);assert.equal((await review(id,3,"submit")).status,400);
  const complete=await patch(id,3,{video});assert.equal(complete.status,200,JSON.stringify(complete.body));
  const version=4;await release(id,version);
  const first=(await read(id)).body.data;assert.deepEqual(first.video,video);assert.match(decodeURIComponent(first.content),/Readable article fallback/);
  const next={...video,videoId:"Example5678",transcript:"Private correction draft / revised transcript"};
  assert.equal((await patch(id,version,{video:next})).status,200);
  assert.deepEqual((await read(id)).body.data.video,video);
  assert.equal((await review(id,5,"submit")).status,200);
  assert.deepEqual((await read(id)).body.data.video,video);
  const preview=await req(admin+"/"+id+"/revisions/5/preview","GET",undefined,editor.user);
  assert.equal(preview.status,200,JSON.stringify(preview.body));assert.deepEqual(preview.body.data.video,next);
  assert.equal((await review(id,4,"approve")).status,409);
  assert.equal((await review(id,5,"approve")).status,200);
  assert.deepEqual((await read(id)).body.data.video,next);
  assert.equal((await patch(id,5,{title:"Edited title while keeping video"})).status,200);
  assert.deepEqual((await req(admin+"/"+id,"GET",undefined,writer.user)).body.data.video,next);
  const withdrawn=await req(admin+"/"+id+"/withdraw","POST",{newsId:id,expectedRevisionVersion:6,expectedLiveRevisionVersion:5},editor.user);
  assert.equal(withdrawn.status,200,JSON.stringify(withdrawn.body));assert.deepEqual(withdrawn.body.data.video,next);assert.equal((await read(id)).status,404);
  assert.equal((await patch(id,7,{video:null,content:"<p>Text article with video removed.</p>"})).status,200);
  await release(id,8);assert.equal((await read(id)).body.data.video,null);
  const list=await req(live+"?pageSize=100");assert.ok(list.body.data.find((row:any)=>row.id===id));
  assert.ok(list.body.data.every((row:any)=>!Object.hasOwn(row,"video")));

  const text=await create(null,{title:"Text fixture "+tag,content:"<p>Still readable text</p>"});assert.equal(text.status,201);
  await release(text.body.data.id,1);assert.equal((await read(text.body.data.id)).body.data.video,null);
  const gallery=await create(null,{title:"Gallery fixture "+tag,content:null,gallery:[{assetId:asset.id,url:asset.url,altText:"Scene photo",caption:"Scene caption",credit:"Fixture photographer"}]});
  assert.equal(gallery.status,201,JSON.stringify(gallery.body));await release(gallery.body.data.id,1);
  assert.equal((await read(gallery.body.data.id)).body.data.gallery.length,1);
  const unregistered=await create({...video,poster:{...video.poster,url:"https://unsigned.invalid/poster.jpg"}},{thumbnailUrl:"https://unsigned.invalid/poster.jpg",thumbnailPublicId:null});
  assert.equal(unregistered.status,201);assert.equal((await review(unregistered.body.data.id,1,"submit")).status,409);
  // Direct fixture attempts simulate metadata corruption after submission; approval and due release must fail closed.
  const due=await create(video,{title:"Scheduled video "+tag});assert.equal(due.status,201);
  const dueId=due.body.data.id;assert.equal((await review(dueId,1,"submit")).status,200);
  const dueTime=new Date(Date.now()+3000);
  const scheduled=await req(admin+"/"+dueId+"/schedule","POST",{newsId:dueId,version:1,schedule:{scheduledFor:dueTime.toISOString(),sourceTimeZone:"UTC"}},editor.user);
  assert.equal(scheduled.status,200,JSON.stringify(scheduled.body));
  const job=await prisma.newsScheduledRelease.findFirstOrThrow({where:{newsId:BigInt(dueId)}});
  await prisma.newsRevision.update({where:{newsId_version:{newsId:BigInt(dueId),version:1}},data:{video:{contractVersion:1,provider:"youtube"}}});
  await sleep(Math.max(0,dueTime.getTime()-Date.now())+150);
  assert.deepEqual(await newsService.runDueSchedule(job.id,BigInt(dueId)),{outcome:"failed",code:"ineligible_revision"});
  assert.equal((await read(dueId)).status,404);
});
