import { enableCatalogForTest } from "./catalog-setting.fixtures";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { mock,test } from "node:test";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import { createApp } from "../src/app";
import { storageAdapter } from "../src/modules/v1/media/storage-adapter";
import { signSession } from "../src/modules/v1/auth/session";
import { fixtureRole,fixtureUser } from "./rbac.fixtures";
import { extractMediaPlacements,inventoryRevisionMedia } from "../src/modules/v1/media/media-registry.service";

test("editorial asset registry is idempotent and protects all revision uses",{
  skip:process.env.RBAC_TEST_DATABASE!=="1",
},async t=>{
  await enableCatalogForTest(t);
  assert.equal(new URL(process.env.DATABASE_URL??"").hostname,"127.0.0.1");
  const suffix=randomUUID().slice(0,8), providerHost="media55-"+suffix+".example.invalid";
  const [role,viewRole,noNewsRole,newsRole,productRole]=await Promise.all([
    fixtureRole("media55_editor_"+suffix,["news.view","news.create","news.update","news.upload","media_assets.view","media_assets.update","media_assets.delete"]),
    fixtureRole("media55_viewer_"+suffix,["news.view","media_assets.view"]),
    fixtureRole("media55_asset_only_"+suffix,["media_assets.view","media_assets.update","media_assets.delete"]),
    fixtureRole("media55_news_only_"+suffix,["news.view"]),
    fixtureRole("media55_product_"+suffix,["products.view","products.update"]),
  ]);
  const [editor,viewer,noNews,newsOnly,product]=await Promise.all([fixtureUser([role]),fixtureUser([viewRole]),fixtureUser([noNewsRole]),fixtureUser([newsRole]),fixtureUser([productRole])]);
  const publisherRole=await fixtureRole("media55_publisher_"+suffix,["news.view","news.update","news.publish"]);
  const publisher=await fixtureUser([publisherRole]);
  const origin="http://localhost:5173",oldOrigins=[...env.CORS_ORIGINS];
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
  const api=createApp().listen(0,"127.0.0.1");
  await new Promise<void>(resolve=>api.once("listening",resolve));
  t.after(async()=>{mock.restoreAll();api.close();env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...oldOrigins);await prisma.$disconnect()});
  const apiBase="http://127.0.0.1:"+(api.address() as AddressInfo).port+"/api/v1";
  const assets="/admin/media/assets",stories="/admin/news";
  const http=async(path:string,method="GET",body?:unknown,token:string|null=editor.token)=>{
    const r=await fetch(apiBase+path,{method,headers:{...(token?{Authorization:"Bearer "+token}:{}),...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});
    return {status:r.status,body:await r.json()};
  };
  const png=Buffer.from([137,80,78,71,13,10,26,10]);
  const destroyed:string[]=[],failDestroy=new Set<string>();
  let failRead=false;
  const signMock=mock.method(storageAdapter,"signDirectUpload",({publicId})=>({uploadUrl:"http://127.0.0.1:1/synthetic",fields:{public_id:publicId}}));
  const find=mock.method(storageAdapter,"findResource",async(publicId:string)=>({
    publicId,secureUrl:"https://"+providerHost+"/"+encodeURIComponent(publicId)+"?fixture=one&variant=raw",
    format:"png",bytes:png.length,width:16,height:16,
  }));
  const read=mock.method(storageAdapter,"readHead",async()=>{if(failRead)throw Error("fixture read failure");return png});
  const destroy=mock.method(storageAdapter,"destroy",async(publicId:string)=>{if(failDestroy.has(publicId))throw Error("fixture provider failure");destroyed.push(publicId)});
  const sign=async(name:string,kind:"news-image"|"product-image"="news-image",token=editor.token)=>{
    const r=await http("/admin/media/direct-uploads","POST",{kind,fileName:name,byteSize:png.length},token);
    assert.equal(r.status,201,JSON.stringify(r.body));
    return r.body.data;
  };
  const finish=(signed:{publicId:string;uploadToken:string},kind="news-image",token=editor.token)=>
    http("/admin/media/direct-uploads/finalize","POST",{kind,publicId:signed.publicId,uploadToken:signed.uploadToken},token);
  const registry=async(publicId:string)=>prisma.mediaAsset.findUniqueOrThrow({where:{provider_publicId:{provider:"cloudinary",publicId}}});
  const create=async(payload:object)=>http(stories,"POST",{title:"Registry fixture "+suffix,...payload});
  const patch=(id:string,version:number,payload:object)=>http(stories+"/"+id,"PATCH",{expectedRevisionVersion:version,...payload});

  // Private runtime role and table grants are enforced independently of route guards.
  const [runtime]=await prisma.$queryRaw<{current_user:string;rolsuper:boolean;rolbypassrls:boolean}[]>`SELECT current_user,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user`;
  assert.equal(runtime.current_user,"app_role");assert.equal(runtime.rolsuper,false);assert.equal(runtime.rolbypassrls,false);
  const privateTables=["media_assets","news_media_references","media_registry_state"];
  for(const table of privateTables) {
    const [rls]=await prisma.$queryRaw<{relrowsecurity:boolean}[]>`SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass(${"public."+table})`;
    assert.equal(rls.relrowsecurity,true);
    const rows=await prisma.$queryRaw<{role:string;can_read:boolean;can_insert:boolean;can_update:boolean;can_delete:boolean}[]>`
      SELECT rolname::text AS role,has_table_privilege(rolname,${"public."+table},'SELECT') AS can_read,
      has_table_privilege(rolname,${"public."+table},'INSERT') AS can_insert,
      has_table_privilege(rolname,${"public."+table},'UPDATE') AS can_update,
      has_table_privilege(rolname,${"public."+table},'DELETE') AS can_delete
      FROM pg_roles WHERE rolname IN ('app_role','anon','authenticated')`;
    assert.equal(rows.find(r=>r.role==="app_role")?.can_read,true);
    assert.equal(rows.find(r=>r.role==="app_role")?.can_delete,false);
    for(const row of rows.filter(x=>x.role!=="app_role")) assert.deepEqual([row.can_read,row.can_insert,row.can_update,row.can_delete],[false,false,false,false]);
  }

  assert.equal((await http(assets,"GET",undefined,null)).status,401);
  for(const token of [noNews.token,newsOnly.token,product.token])assert.equal((await http(assets,"GET",undefined,token)).status,403);

  // Concurrent requests return exactly the same durable asset/time. A replay
  // must not hit even a now-failing provider or attempt destructive cleanup.
  const signed=await sign("reuse-cover.png");
  const racing=await Promise.all([finish(signed),finish(signed)]);
  assert.deepEqual(racing.map(r=>r.status),[201,201],JSON.stringify(racing));
  assert.deepEqual(racing[0].body,racing[1].body);
  const a=await registry(signed.publicId);
  assert.equal(racing[0].body.data.assetId,a.id);
  const before=[find.mock.callCount(),read.mock.callCount(),destroy.mock.callCount()];
  failRead=true;
  assert.deepEqual((await finish(signed)).body,racing[0].body);
  assert.deepEqual([find.mock.callCount(),read.mock.callCount(),destroy.mock.callCount()],before);
  failRead=false;
  assert.equal(await prisma.mediaAsset.count({where:{provider:"cloudinary",publicId:a.publicId}}),1);
  assert.equal((await http(assets+"/"+a.id)).body.data.usageCount,0);
  const productSign=await sign("product-path.png","product-image",product.token);
  assert.equal((await finish(productSign,"product-image",product.token)).status,201);
  assert.equal(await prisma.mediaAsset.count({where:{publicId:productSign.publicId}}),0);

  const photo={url:a.url,altText:"Gallery independent alt",caption:"Gallery description",credit:"Placement credit"};
  const encoded=encodeURIComponent('<p>News body<img src="'+a.url.replace("&","&amp;")+'" alt="Inline A"><img src="'+a.url.replace("&","&amp;")+'" alt="Inline B"><script><img src="https://evil.invalid/a.png"></script></p>');
  const first=await create({thumbnailUrl:a.url,thumbnailPublicId:a.publicId,thumbnailAltText:"Cover alt",thumbnailCredit:"Cover placement credit",gallery:[photo,photo],content:encoded});
  assert.equal(first.status,201,JSON.stringify(first.body));
  const id1=first.body.data.id;
  const second=await create({thumbnailUrl:a.url,thumbnailPublicId:a.publicId,thumbnailAltText:"Second story alt"});
  assert.equal(second.status,201);
  const id2=second.body.data.id;
  const uses=await prisma.newsMediaReference.findMany({where:{assetId:a.id}});
  assert.equal(uses.length,6);
  assert.equal(uses.filter(u=>u.placement==="COVER").length,2);
  assert.equal(uses.filter(u=>u.placement==="GALLERY").length,2);
  assert.equal(uses.filter(u=>u.placement==="INLINE").length,2);
  assert.ok(uses.every(u=>u.sourceUrl===a.url));
  assert.equal((await http(assets+"/"+a.id)).body.data.usageCount,6);
  const ids=new Set<string>();let cursor:string|null=null;
  do{
    const page=await http(assets+"/"+a.id+"/usage?limit=2"+(cursor?"&cursor="+cursor:""),"GET",undefined,viewer.token);
    assert.equal(page.status,200);assert.ok(page.body.data.length<=2);
    for(const u of page.body.data){assert.ok(!ids.has(u.id));ids.add(u.id);assert.ok([id1,id2].includes(u.newsId));assert.equal(u.isLive,false);assert.equal(u.resolved,true);assert.equal(u.content,undefined);}
    cursor=page.body.nextCursor;
  }while(cursor);
  assert.equal(ids.size,6);
  assert.equal((await http(assets+"/"+a.id+"/usage","GET",undefined,noNews.token)).status,403);
  assert.equal((await http(assets+"/"+a.id,"PATCH",{rights:"CC BY fixture"},viewer.token)).status,403);
  const metadata=await http(assets+"/"+a.id,"PATCH",{rights:"  Fixture license  ",credit:"Asset default credit"});
  assert.equal(metadata.status,200);
  assert.equal(metadata.body.data.rights,"Fixture license");
  assert.equal((await http(assets+"/"+a.id,"PATCH",{rights:"x".repeat(1001)})).status,400);
  assert.equal((await http(assets+"/"+a.id,"PATCH",{publicId:"replacement"})).status,400);
  assert.equal((await http(stories+"/"+id1)).body.data.thumbnailCredit,"Cover placement credit");
  assert.equal((await http(stories+"/"+id1)).body.data.gallery[0].credit,"Placement credit");
  assert.equal((await http(stories+"/"+id1)).body.data.thumbnailAltText,"Cover alt");
  assert.equal((await http(assets+"/"+a.id,"DELETE",undefined,viewer.token)).status,403);
  const blocked=await http(assets+"/"+a.id,"DELETE");
  assert.equal(blocked.status,409);assert.equal(destroy.mock.callCount(),0);
  assert.equal((await registry(a.publicId)).status,"ACTIVE");
  await assert.rejects(prisma.mediaAsset.update({where:{id:a.id},data:{status:"DELETING"}}));
  await assert.rejects(prisma.mediaAsset.update({where:{id:a.id},data:{url:"https://wrong.invalid/fake.png"}}));
  await assert.rejects(prisma.newsMediaReference.update({where:{id:uses[0].id},data:{assetId:null}}));
  const incorrect=await patch(id1,1,{thumbnailPublicId:"different-provider-id"});
  assert.equal(incorrect.status,409);
  assert.equal((await http(stories+"/"+id1)).body.data.revisionVersion,1);
  const removed=await patch(id1,1,{thumbnailUrl:null,thumbnailPublicId:null,gallery:[],content:"<p>New revision with no images</p>"});
  assert.equal(removed.status,200,JSON.stringify(removed.body));
  assert.equal(await prisma.newsMediaReference.count({where:{newsId:BigInt(id1),version:2}}),0);
  assert.equal((await http(assets+"/"+a.id)).body.data.usageCount,6);
  assert.equal((await http(assets+"/"+a.id,"DELETE")).status,409); // Historical placement retained.
  assert.equal(destroy.mock.callCount(),0);

  // Search pagination is stable, bounded and insensitive; metadata remains separate.
  const bSigned=await sign("second-search.png");assert.equal((await finish(bSigned)).status,201);
  const b=await registry(bSigned.publicId);
  const cSigned=await sign("third-search.png");assert.equal((await finish(cSigned)).status,201);
  const c=await registry(cSigned.publicId);
  let searchCursor:string|null=null; const searchIds=new Set<string>();
  do {
    const list=await http(assets+"?limit=1&q="+encodeURIComponent(providerHost.toUpperCase())+(searchCursor?"&cursor="+searchCursor:""));
    assert.equal(list.status,200);for(const row of list.body.data){assert.ok(!searchIds.has(row.id));searchIds.add(row.id);}
    searchCursor=list.body.nextCursor;
  }while(searchCursor);
  assert.deepEqual(searchIds,new Set([a.id,b.id,c.id]));
  assert.equal((await http(assets+"?limit=101")).status,400);

  // A historical prior-prefix row is not assumed indexed. Dry run has no
  // writes; explicit apply makes exact placements and keeps unmatched URLs.
  const legacy=await prisma.news.create({data:{title:"Legacy registry "+suffix,slug:"legacy-registry-"+suffix,
    revisions:{create:{version:1,title:"Legacy registry",thumbnailUrl:b.url,thumbnailPublicId:b.publicId,
      gallery:[{url:"https://external.example.invalid/raw.png",altText:"External",caption:"Existing",credit:"Existing"}]}}}});
  const rev=await prisma.newsRevision.findUniqueOrThrow({where:{newsId_version:{newsId:legacy.id,version:1}}});
  assert.equal(rev.mediaReferencesIndexed,false);
  const dry=await inventoryRevisionMedia(rev);
  assert.equal(dry.length,2);assert.equal(dry[0].assetId,b.id);assert.equal(dry[1].assetId,null);
  assert.equal(await prisma.newsMediaReference.count({where:{newsId:legacy.id}}),0);
  assert.equal((await http(assets+"/"+c.id,"DELETE")).status,409); // unindexed legacy blocks destructive actions
  // Apply the explicit local synthetic inventory to all earlier test fixtures.
  for(const previous of await prisma.newsRevision.findMany({where:{mediaReferencesIndexed:false}})) await inventoryRevisionMedia(previous,true);
  assert.equal((await prisma.newsRevision.findUniqueOrThrow({where:{newsId_version:{newsId:legacy.id,version:1}}})).mediaReferencesIndexed,true);
  assert.equal(await prisma.newsMediaReference.count({where:{newsId:legacy.id}}),2);
  await inventoryRevisionMedia(rev,true);
  assert.equal(await prisma.newsMediaReference.count({where:{newsId:legacy.id}}),2);
  assert.equal((await http(assets+"/"+b.id,"DELETE")).status,409);

  // Provider failure is retryable but cannot make the object linkable.
  failDestroy.add(c.publicId);
  assert.equal((await http(assets+"/"+c.id,"DELETE")).status,502);
  assert.equal((await registry(c.publicId)).status,"DELETE_FAILED");
  assert.equal((await create({thumbnailUrl:c.url,thumbnailPublicId:c.publicId})).status,409);
  failDestroy.delete(c.publicId);
  assert.equal((await http(assets+"/"+c.id,"DELETE")).body.data.status,"DELETED");
  const destroyedCount=destroy.mock.callCount();
  assert.equal((await http(assets+"/"+c.id,"DELETE")).body.data.status,"DELETED");
  assert.equal(destroy.mock.callCount(),destroyedCount);
  assert.equal((await finish(cSigned)).status,409);
  assert.equal((await create({thumbnailUrl:c.url,thumbnailPublicId:c.publicId})).status,409);
  await assert.rejects(prisma.mediaAsset.update({where:{id:c.id},data:{status:"ACTIVE"}}));

  // Registration must resolve an exact earlier unresolved URL, without
  // attributing a transformed or external URL to this provider.
  const dSigned=await sign("late-finalization.png");
  const dUrl="https://"+providerHost+"/"+encodeURIComponent(dSigned.publicId)+"?fixture=one&variant=raw";
  const late=await create({thumbnailUrl:dUrl,thumbnailPublicId:dSigned.publicId});
  assert.equal(late.status,201);
  assert.equal(await prisma.newsMediaReference.count({where:{newsId:BigInt(late.body.data.id),assetId:null}}),1);
  assert.equal((await finish(dSigned)).status,201);
  const d=await registry(dSigned.publicId);
  assert.equal((await http(assets+"/"+d.id)).body.data.usageCount,1);
  assert.equal((await http(assets+"/"+d.id,"DELETE")).status,409);

  // Concurrent deletion/reference creation either preserves the use and
  // refuses deletion, or commits a tombstone and rejects the new use.
  const raceSigned=await sign("race.png");assert.equal((await finish(raceSigned)).status,201);
  const raceAsset=await registry(raceSigned.publicId);
  const [useRace,deleteRace]=await Promise.all([create({thumbnailUrl:raceAsset.url,thumbnailPublicId:raceAsset.publicId}),http(assets+"/"+raceAsset.id,"DELETE")]);
  assert.ok((useRace.status===201&&deleteRace.status===409)||(useRace.status===409&&deleteRace.status===200),JSON.stringify([useRace,deleteRace]));
  assert.equal(destroyed.includes(raceAsset.publicId),deleteRace.status===200);
  assert.equal(await prisma.newsMediaReference.count({where:{assetId:raceAsset.id}}),useRace.status===201?1:0);

  // Catalog uses are also protected, without changing the separate uploader.
  const catalogSigned=await sign("catalog-reuse.png");assert.equal((await finish(catalogSigned)).status,201);
  const catAsset=await registry(catalogSigned.publicId);
  const catalog=await prisma.product.create({data:{name:"Synthetic shared asset "+suffix}});
  await prisma.productImage.create({data:{productId:catalog.id,imageUrl:catAsset.url,publicId:catAsset.publicId}});
  assert.equal((await http(assets+"/"+catAsset.id,"DELETE")).status,409);
  assert.ok(!destroyed.includes(catAsset.publicId));

  // Exact approved, private, and withdrawal-copied revision uses remain in
  // history, with live state projected separately from private placement data.
  const releaseSigned=await sign("withdrawal.png");assert.equal((await finish(releaseSigned)).status,201);
  const releaseAsset=await registry(releaseSigned.publicId);
  const category=await prisma.newsCategory.create({data:{name:"Asset release "+suffix,slug:"asset-release-"+suffix,status:true}});
  const release=await create({author:"Fixture editor",categoryId:String(category.id),thumbnailUrl:releaseAsset.url,thumbnailPublicId:releaseAsset.publicId,thumbnailAltText:"A synthetic cover",content:"<p>Publication body</p>"});
  assert.equal(release.status,201);
  const releaseId=release.body.data.id;
  async function review(action:string,body:object,user=editor.user){
    const r=await fetch(apiBase+stories+"/"+releaseId+"/"+action,{method:"POST",headers:{Cookie:"dx_session="+signSession(user,true),Origin:origin,"Content-Type":"application/json"},body:JSON.stringify(body)});
    return {status:r.status,body:await r.json()};
  }
  assert.equal((await review("submit",{newsId:releaseId,version:1})).status,200);
  assert.equal((await review("approve",{newsId:releaseId,version:1},publisher.user)).status,200);
  assert.equal((await http(assets+"/"+releaseAsset.id+"/usage")).body.data[0].isLive,true);
  assert.equal((await patch(releaseId,1,{thumbnailCredit:"Working credit"})).status,200);
  assert.equal((await review("withdraw",{newsId:releaseId,expectedRevisionVersion:2,expectedLiveRevisionVersion:1},publisher.user)).status,200);
  const afterWithdrawal=(await http(assets+"/"+releaseAsset.id+"/usage")).body.data;
  assert.equal(afterWithdrawal.length,3);
  assert.deepEqual(afterWithdrawal.map((x:any)=>x.version).sort(),[1,2,3]);
  assert.ok(afterWithdrawal.every((x:any)=>!x.isLive));
  assert.equal((await http(assets+"/"+releaseAsset.id,"DELETE")).status,409);

  // Unresolved transformed/same-host references are retained but not guessed.
  const ambiguousSigned=await sign("ambiguous.png");assert.equal((await finish(ambiguousSigned)).status,201);
  const amb=await registry(ambiguousSigned.publicId);
  const external=await create({thumbnailUrl:"https://"+providerHost+"/transformation/unknown.png"});
  assert.equal(external.status,201);
  const unresolved=await prisma.newsMediaReference.findFirstOrThrow({where:{newsId:BigInt(external.body.data.id)}});
  assert.equal(unresolved.assetId,null);
  assert.equal((await http(assets+"/"+amb.id,"DELETE")).status,409);
  assert.ok(!destroyed.includes(amb.publicId));
  // The provider was synthetic; no real network traffic occurred.
  assert.ok(signMock.mock.callCount()>0);
});

test("media placement extraction parses sanitized encoded HTML, preserves exact occurrences and unresolved legacy URLs",()=>{
  const row={newsId:1n,version:1,thumbnailUrl:"external-relative.png",thumbnailPublicId:null,
    gallery:[{url:"https://example.test/a.png"},{url:"https://example.test/a.png"}],
    content:encodeURIComponent('<p><img src="https://example.test/a.png?x=1&amp;y=2"><img src="https://example.test/a.png?x=1&amp;y=2"><img src="javascript:alert(1)"><script><img src="https://evil.invalid/a"></script></p>')};
  const uses=extractMediaPlacements(row);
  assert.deepEqual(uses.map(u=>[u.placement,u.ordinal,u.sourceUrl]),[
    ["COVER",0,"external-relative.png"],["GALLERY",0,"https://example.test/a.png"],["GALLERY",1,"https://example.test/a.png"],
    ["INLINE",0,"https://example.test/a.png?x=1&y=2"],["INLINE",1,"https://example.test/a.png?x=1&y=2"],
  ]);
});
