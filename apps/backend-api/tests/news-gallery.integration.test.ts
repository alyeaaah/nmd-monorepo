import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { signSession } from "../src/modules/v1/auth/session";
import { inventoryRevisionMedia } from "../src/modules/v1/media/media-registry.service";

test("ordered photo stories validate exact assets and release only the approved sequence", {
  skip:process.env.RBAC_TEST_DATABASE!=="1",
}, async t => {
  assert.equal(new URL(process.env.DATABASE_URL??"").hostname,"127.0.0.1");
  const [runtime]=await prisma.$queryRaw<{current_user:string;rolsuper:boolean;rolbypassrls:boolean}[]>`SELECT current_user,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user`;
  assert.deepEqual(runtime,{current_user:"app_role",rolsuper:false,rolbypassrls:false});
  const suffix=randomUUID().slice(0,8),origin="http://localhost:5173";
  const writerRole=await fixtureRole("gallery58_writer_"+suffix,["news.view","news.create","news.update"]);
  const editorRole=await fixtureRole("gallery58_publisher_"+suffix,["news.view","news.update","news.publish"]);
  const writer=await fixtureUser([writerRole]),publisher=await fixtureUser([editorRole]);
  const category=await prisma.newsCategory.create({data:{name:"Photo fixture",slug:"photo-58-"+suffix,status:true}});
  const host="https://gallery58-"+suffix+".invalid/";
  const makeAsset=(name:string,status:"ACTIVE"|"DELETED"="ACTIVE")=>prisma.mediaAsset.create({data:{
    provider:"fixture",publicId:"gallery58-"+suffix+"-"+name,resourceType:"image",
    url:host+name+".png",format:"png",byteSize:128,verified:true,verifiedBy:writer.user.id,status,
  }});
  const [a,b,deleted]=await Promise.all([makeAsset("first"),makeAsset("second"),makeAsset("retired","DELETED")]);
  const oldOrigins=[...env.CORS_ORIGINS],priorPublic=env.PUBLIC_SITE_URL,priorSecret=env.REVALIDATE_SECRET;
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
  env.REVALIDATE_SECRET=undefined; // no external cache/provider request
  const server=createApp().listen(0,"127.0.0.1");
  await new Promise<void>(resolve=>server.once("listening",resolve));
  t.after(async()=>{server.close();env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...oldOrigins);
    env.PUBLIC_SITE_URL=priorPublic;env.REVALIDATE_SECRET=priorSecret;await prisma.$disconnect()});
  const base="http://127.0.0.1:"+(server.address() as AddressInfo).port+"/api/v1";
  const http=async(path:string,method="GET",body?:unknown,actor?:typeof writer.user)=>{
    const res=await fetch(base+path,{method,headers:{Origin:origin,...(actor?{Cookie:"dx_session="+signSession(actor,true)}:{}),
      ...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});
    return {status:res.status,body:await res.json() as any};
  };
  const photo=(asset:typeof a,position:number,altText:string)=>({assetId:asset.id,position,url:asset.url,
    altText,caption:"Caption "+altText,credit:"Synthetic photographer"});
  const original=[photo(a,0,"First scene"),photo(b,1,"Second scene"),photo(a,2,"Repeated scene from another context")];
  const basePayload={title:"Gallery-only fixture "+suffix,author:"Synthetic reporter",categoryId:String(category.id),
    thumbnailUrl:a.url,thumbnailPublicId:a.publicId,thumbnailAltText:"Cover photo",content:null,metaDescription:"Gallery summary"};
  const create=(gallery:unknown)=>http("/admin/news","POST",{...basePayload,gallery},writer.user);
  const admin=(id:string)=>"/admin/news/"+id;
  const live=(id:string)=>"/public/news/"+id;
  const review=(id:string,version:number,action:"submit"|"approve")=>http(admin(id)+"/"+action,"POST",{newsId:id,version},action==="submit"?writer.user:publisher.user);
  const patch=(id:string,version:number,body:object)=>http(admin(id),"PATCH",{expectedRevisionVersion:version,...body},writer.user);
  const count=()=>prisma.news.count({where:{title:basePayload.title}});
  const baseline=await count();
  for(const [label,gallery,status] of [
    ["missing image",[{...original[0],url:host+"missing.png"}],400],
    ["spoofed asset ID",[{...original[0],assetId:b.id}],409],
    ["deleted asset",[photo(deleted,0,"Deleted")],409],
    ["blank alt",[{...original[0],altText:"   "}],400],
    ["punctuation-only alt",[{...original[0],altText:"..."}],400],
    ["blank credit",[{...original[0],credit:""}],400],
    ["punctuation-only credit",[{...original[0],credit:"—"}],400],
    ["blank caption",[{...original[0],caption:" "}],400],
    ["duplicate positions",[original[0],{...original[1],position:0}],400],
    ["noncontiguous positions",[{...original[0],position:2}],400],
    ["mixed positions",[original[0],{...original[1],position:undefined}],400],
    ["insecure image",[{...original[0],url:"http://example.test/photo.png"}],400],
  ] as const) {
    const result=await create(gallery);assert.equal(result.status,status,label+": "+JSON.stringify(result.body));
    assert.equal(await count(),baseline,"rejected gallery did not create a story");
  }
  const created=await create(original);assert.equal(created.status,201,JSON.stringify(created.body));
  const id=created.body.data.id as string,newsId=BigInt(id);
  assert.deepEqual(created.body.data.gallery,original);
  const refs=(version:number)=>prisma.newsMediaReference.findMany({where:{newsId,version,placement:"GALLERY"},orderBy:{ordinal:"asc"}});
  assert.deepEqual((await refs(1)).map(ref=>[ref.ordinal,ref.assetId,ref.sourceUrl]),original.map(photo=>[photo.position,photo.assetId,photo.url]));
  assert.equal((await http(live(id))).status,404);
  assert.equal((await review(id,1,"submit")).status,200);
  assert.equal((await review(id,1,"approve")).status,200);
  const publicSeq=(gallery:typeof original)=>gallery.map(({assetId:_assetId,...entry})=>entry);
  const firstPublic=(await http(live(id))).body.data;
  assert.deepEqual(firstPublic.gallery,publicSeq(original));
  assert.equal(firstPublic.content,null);
  const adminList=await http("/admin/news?q="+encodeURIComponent(basePayload.title),"GET",undefined,writer.user);
  const publicList=await http("/public/news?q="+encodeURIComponent(basePayload.title));
  assert.ok(adminList.body.data.some((row:any)=>row.id===id&&!Object.hasOwn(row,"gallery")));
  assert.ok(publicList.body.data.some((row:any)=>row.id===id&&!Object.hasOwn(row,"gallery")));

  const reordered=[photo(b,0,"Second becomes first"),photo(a,1,"First becomes second")];
  // The revision and its references are one transaction. A cover mismatch is
  // discovered by registry indexing after the proposed revision is inserted.
  const failed=await patch(id,1,{gallery:reordered,thumbnailPublicId:b.publicId});
  assert.equal(failed.status,409,JSON.stringify(failed.body));
  assert.equal(await prisma.newsRevision.count({where:{newsId}}),1);
  assert.equal(await prisma.newsMediaReference.count({where:{newsId,version:2}}),0);
  assert.deepEqual((await http(live(id))).body.data,firstPublic);
  const invalid=await patch(id,1,{gallery:[...reordered,{...reordered[1],position:1}]});
  assert.equal(invalid.status,400);
  assert.equal(await prisma.newsRevision.count({where:{newsId}}),1);
  const changed=await patch(id,1,{gallery:reordered});assert.equal(changed.status,200,JSON.stringify(changed.body));
  assert.deepEqual(changed.body.data.gallery,reordered);
  assert.deepEqual((await refs(2)).map(ref=>[ref.ordinal,ref.assetId]),reordered.map(photo=>[photo.position,photo.assetId]));
  assert.equal((await refs(1)).length,3,"historical references retained");
  assert.deepEqual((await http(live(id))).body.data,firstPublic);
  assert.equal((await review(id,2,"submit")).status,200);
  assert.deepEqual((await http(live(id))).body.data,firstPublic,"pending reorder is private");
  assert.equal((await review(id,1,"approve")).status,409);
  assert.equal((await review(id,2,"approve")).status,200);
  const released=(await http(live(id))).body.data;
  assert.deepEqual(released.gallery,publicSeq(reordered));
  assert.equal(released.publishedAt,firstPublic.publishedAt);

  // A URL-only registered client is normalized without guessing identity.
  const urlOnly=await create([{url:a.url,altText:"Legacy client alt",caption:"Legacy client caption",credit:"Known credit"}]);
  assert.equal(urlOnly.status,201);
  assert.deepEqual(urlOnly.body.data.gallery,[{assetId:a.id,position:0,url:a.url,altText:"Legacy client alt",caption:"Legacy client caption",credit:"Known credit"}]);
  // Preserve the old valid public/legacy snapshot, never synthesize a link.
  const legacyGallery=[{url:host+"legacy-external.png",altText:"Legacy photo",caption:"Legacy caption",credit:"Legacy credit"}];
  const legacy=await prisma.news.create({data:{title:"Legacy gallery "+suffix,slug:"legacy-gallery-"+suffix,publicationStatus:"PUBLISHED",publishedAt:new Date("2026-01-01"),
    revisions:{create:{version:1,status:"APPROVED",title:"Legacy gallery",author:"Fixture reporter",categoryId:category.id,thumbnailUrl:a.url,thumbnailPublicId:a.publicId,
      thumbnailAltText:"Cover alt",gallery:legacyGallery}}}});
  await prisma.news.update({where:{id:legacy.id},data:{liveRevisionVersion:1}});
  const legacyId=String(legacy.id);
  assert.deepEqual((await http(live(legacyId))).body.data.gallery,legacyGallery);
  const legacyDraft=await patch(legacyId,1,{title:"Legacy edited without replacing gallery"});
  assert.equal(legacyDraft.status,200);assert.deepEqual(legacyDraft.body.data.gallery,legacyGallery);
  const unresolved=await prisma.newsMediaReference.findFirstOrThrow({where:{newsId:legacy.id,version:2,placement:"GALLERY"}});
  assert.equal(unresolved.assetId,null);
  assert.equal((await review(legacyId,2,"submit")).status,409);
  assert.deepEqual((await http(live(legacyId))).body.data.gallery,legacyGallery);

  // A malformed preexisting candidate can bypass normal create only via
  // fixture DB setup. Both review gates fail closed on missing reference rows.
  const malformed=await prisma.news.create({data:{title:"Unindexed candidate "+suffix,slug:"gallery-unindexed-"+suffix,
    revisions:{create:{version:1,title:"Unindexed candidate",author:"Fixture reporter",categoryId:category.id,thumbnailUrl:a.url,thumbnailPublicId:a.publicId,
      thumbnailAltText:"Cover alt",gallery:[original[0]]}}}});
  const malformedId=String(malformed.id);
  assert.equal((await review(malformedId,1,"submit")).status,409);
  await prisma.newsRevision.update({where:{newsId_version:{newsId:malformed.id,version:1}},data:{status:"SUBMITTED"}});
  assert.equal((await review(malformedId,1,"approve")).status,409);
  assert.equal((await http(live(malformedId))).status,404);
  assert.equal(await prisma.newsReviewDecision.count({where:{newsId:malformed.id}}),0);

  // Even when a legacy inventory links by exact URL, a mismatched stored
  // registry ID must not pass human approval.
  const mismatched=await prisma.news.create({data:{title:"Mismatched candidate "+suffix,slug:"gallery-mismatch-"+suffix,
    revisions:{create:{version:1,status:"SUBMITTED",title:"Mismatched candidate",author:"Fixture reporter",categoryId:category.id,thumbnailUrl:a.url,thumbnailPublicId:a.publicId,
      thumbnailAltText:"Cover alt",gallery:[{...original[0],assetId:b.id}]}}}});
  const malformedRev=await prisma.newsRevision.findUniqueOrThrow({where:{newsId_version:{newsId:mismatched.id,version:1}}});
  await inventoryRevisionMedia(malformedRev,true);
  assert.equal((await prisma.newsMediaReference.findFirstOrThrow({where:{newsId:mismatched.id,placement:"GALLERY"}})).assetId,null);
  assert.equal((await review(String(mismatched.id),1,"approve")).status,409);
  assert.equal((await http(live(String(mismatched.id)))).status,404);
});
