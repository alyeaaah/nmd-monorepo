import { enableCatalogForTest } from "./catalog-setting.fixtures";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, mock } from "node:test";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { storageAdapter } from "../src/modules/v1/media/storage-adapter";
import { publicProductDtoSchema, publicProductListItemDtoSchema, openProductListResponseSchema, createGeneralProductRequestSchema } from "@repo/shared-schema";

test("general product resulting-record validation, explicit publication and public allowlist",{
  skip:process.env.RBAC_TEST_DATABASE!=="1",
},async t=>{
  await enableCatalogForTest(t);
  assert.equal(new URL(process.env.DATABASE_URL??"").hostname,"127.0.0.1");
  const [runtime]=await prisma.$queryRaw<{current_user:string;rolsuper:boolean;rolbypassrls:boolean}[]>`SELECT current_user,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user`;
  assert.deepEqual(runtime,{current_user:"app_role",rolsuper:false,rolbypassrls:false});
  const name="general59_"+randomUUID().slice(0,8), origin="http://localhost:5173";
  const grants=await fixtureRole(name,["products.view","products.create","products.update","products.delete"]);
  const reader=await fixtureRole(name+"_viewer",["products.view"]);
  const other=await fixtureRole(name+"_news",["news.view","news.upload"]);
  const [writer,second,viewer,news]=await Promise.all([fixtureUser([grants]),fixtureUser([grants]),fixtureUser([reader]),fixtureUser([other])]);
  const categories=await Promise.all([
    prisma.productCategory.create({data:{name:name+"_active",status:true,description:"PRIVATE_CATEGORY_DESCRIPTION_59"}}),
    prisma.productCategory.create({data:{name:name+"_inactive",status:false}}),
    prisma.productCategory.create({data:{name:name+"_deleted",status:true,deletedAt:new Date()}}),
  ]);
  const active=categories[0].id.toString(),disabled=categories[1].id.toString(),deleted=categories[2].id.toString();
  const form=await prisma.dosageForm.create({data:{name:name+"_dosage"}});
  const legacy=await prisma.product.create({data:{name:name+"_legacy",categoryId:categories[0].id,publicationStatus:"PUBLISHED",publishedAt:new Date("2042-01-01"),
    indication:"Clinical raw note 59",composition:encodeURIComponent("<p>Encoded clinical composition 59</p>"),dosageFormId:form.id,images:{create:{imageUrl:"https://fixture.invalid/legacy.png",publicId:"legacy-59-"+name}},
    warnings:{create:{labelTitle:"Legacy warning",status:"CONSULT_DOCTOR",description:"Preserve all raw data"}}},include:{images:true,warnings:true}});

  const oldOrigins=[...env.CORS_ORIGINS];env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
  const oldSecret=env.REVALIDATE_SECRET;env.REVALIDATE_SECRET=undefined;
  const png=Buffer.from([137,80,78,71,13,10,26,10]);
  mock.method(storageAdapter,"signDirectUpload",({publicId})=>({uploadUrl:"http://127.0.0.1:1/synthetic",fields:{public_id:publicId}}));
  mock.method(storageAdapter,"findResource",async(publicId:string)=>({publicId,secureUrl:"https://fixture.invalid/"+publicId,format:"png",bytes:png.length,width:100,height:100}));
  mock.method(storageAdapter,"readHead",async()=>png);
  mock.method(storageAdapter,"destroy",async()=>{throw Error("Unexpected provider delete");});
  const server=createApp().listen(0,"127.0.0.1");
  await new Promise<void>(resolve=>server.once("listening",resolve));
  t.after(async()=>{mock.restoreAll();server.close();env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...oldOrigins);env.REVALIDATE_SECRET=oldSecret;await prisma.$disconnect();});
  const base="http://127.0.0.1:"+(server.address() as AddressInfo).port+"/api/v1";
  const request=async(path:string,method="GET",body?:unknown,token?:string)=>{
    const r=await fetch(base+path,{method,headers:{Origin:origin,...(token?{Authorization:"Bearer "+token}:{}),...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});
    return {status:r.status,body:await r.json() as any};
  };
  const must=(r:{status:number;body:any},status:number)=>{assert.equal(r.status,status,JSON.stringify(r.body));return r.body.data;};
  const general="/admin/products/general",admin="/admin/products",pub="/public/products";
  async function finalizedImage(token:string,kind="product-image"){
    const signed=must(await request("/admin/media/direct-uploads","POST",{kind,fileName:"fixture.png",byteSize:png.length},token),201);
    const asset=must(await request("/admin/media/direct-uploads/finalize","POST",{kind,publicId:signed.publicId,uploadToken:signed.uploadToken},token),201);
    return {imageUrl:asset.url,publicId:asset.publicId,receipt:asset.productImageReceipt,isPrimary:true};
  }
  assert.equal(createGeneralProductRequestSchema.safeParse({name,images:[{imageUrl:"invalid",publicId:"x"}]}).success,false);
  assert.equal((await request(general,"POST",{name})).status,401);
  assert.equal((await request(general,"POST",{name},viewer.token)).status,403);
  for(const key of ["catalogEligible","publicationStatus","type","indication","dosages"]){
    assert.equal((await request(general,"POST",{name,[key]:true},writer.token)).status,400);
  }
  assert.equal((await request(general,"POST",{name,categoryId:disabled},writer.token)).status,400);
  assert.equal((await request(general,"POST",{name,categoryId:deleted},writer.token)).status,400);
  const initial=must(await request(general,"POST",{name},writer.token),201);
  assert.equal(initial.publicationStatus,"DRAFT");assert.equal(initial.catalogEligible,true);assert.equal(initial.description,null);
  assert.deepEqual(initial.images,[]); assert.equal(initial.categoryId,null);
  assert.equal((await request(pub+"/"+initial.id)).status,404);
  const draftList=must(await request(pub+"?q="+name),200);assert.deepEqual(draftList,[]);
  const record=async()=>prisma.product.findUniqueOrThrow({where:{id:BigInt(initial.id)},include:{images:true,warnings:true}});
  const state0=await record();
  const edit=(body:object,expectedUpdatedAt=initial.updatedAt,token=writer.token)=>request(general+"/"+initial.id,"PUT",{expectedUpdatedAt,...body},token);
  const release=(body:object={},expectedUpdatedAt=initial.updatedAt)=>request(general+"/"+initial.id+"/publish","POST",{expectedUpdatedAt,...body},writer.token);
  assert.equal((await release()).status,400);assert.deepEqual(await record(),state0);
  assert.equal((await edit({categoryId:active},initial.updatedAt,viewer.token)).status,403);
  assert.equal((await request(general+"/"+legacy.id,"PUT",{expectedUpdatedAt:legacy.updatedAt.toISOString(),description:"No reclassification"},writer.token)).status,409);
  assert.equal((await request(general+"/"+legacy.id+"/publish","POST",{expectedUpdatedAt:legacy.updatedAt.toISOString()},writer.token)).status,409);
  const legacyAfter=await prisma.product.findUniqueOrThrow({where:{id:legacy.id},include:{images:true,warnings:true}});
  assert.deepEqual(legacyAfter,legacy);

  const image=await finalizedImage(writer.token),foreign=await finalizedImage(second.token),editorial=await finalizedImage(news.token,"news-image");
  assert.ok(image.receipt);assert.ok(foreign.receipt);assert.equal(editorial.receipt,undefined);
  for(const bad of [
    {...image,imageUrl:"javascript:alert(1)"},
    {...image,imageUrl:"https://actor:pass@fixture.invalid/a"},
    {...image,imageUrl:"https://fixture.invalid/different"},
    {...image,publicId:"tampered"},
    {...image,receipt:undefined},
    {...foreign},
    {...editorial},
    {...image,receipt:image.receipt+"x"},
  ]){
    assert.equal((await edit({images:[bad]})).status,400,JSON.stringify(bad));
    assert.deepEqual(await record(),state0);
  }
  assert.equal((await edit({images:[image,image]})).status,400);
  const withCategory=must(await edit({categoryId:active}),200);
  assert.notEqual(withCategory.updatedAt,initial.updatedAt);
  assert.equal((await edit({description:"stale"})).status,409);
  assert.equal((await release({description:"<script>alert(1)</script>&nbsp;",images:[image]},withCategory.updatedAt)).status,400);
  const saved=must(await edit({description:encodeURIComponent('<p>General <strong>description</strong><script>alert(1)</script><img src="https://tracking.invalid/pixel"/><a href="javascript:alert(1)">safe text</a></p>'),images:[image]},withCategory.updatedAt),200);
  assert.equal(saved.categoryId,active);assert.equal(saved.images.length,1);
  assert.equal(saved.publicationStatus,"DRAFT");const stored=decodeURIComponent(saved.description);
  assert.ok(stored.includes("<strong>description</strong>"));
  assert.ok(!/<script|tracking\.invalid|javascript:|alert\(1\)/i.test(stored));
  assert.equal((await request(pub+"/"+saved.id)).status,404);
  const storedImage=saved.images[0];
  const initialImageId=storedImage.id;
  const savedRecord=await record();
  // Legacy routes must not edit/attach/publish general rows.
  assert.equal((await request(admin+"/"+saved.id,"PUT",{name:"old clinical edit"},writer.token)).status,409);
  assert.equal((await request(admin+"/"+saved.id+"/images","POST",{imageUrl:"https://fixture.invalid/other"},writer.token)).status,409);
  assert.deepEqual(await record(),savedRecord);
  const published=must(await release({},saved.updatedAt),200);
  assert.equal(published.publicationStatus,"PUBLISHED");assert.ok(published.publishedAt);
  assert.equal(published.dosageFormId,null);assert.equal(published.indication,null);assert.deepEqual(published.warnings,[]);
  assert.equal(published.images[0].id,initialImageId);
  const publicDetail=must(await request(pub+"/"+saved.id),200);
  assert.deepEqual(publicProductDtoSchema.parse(publicDetail),publicDetail);
  assert.equal(publicDetail.description,published.description);
  assert.deepEqual(publicDetail.category,{id:active,name:categories[0].name});
  assert.deepEqual(Object.keys(publicDetail.images[0]).sort(),["imageUrl","isPrimary","sortOrder"]);
  for(const key of ["catalogEligible","publicationStatus","isActive","type","dosageFormId","indication","composition","warnings","package","updatedAt","deletedAt"])assert.ok(!Object.hasOwn(publicDetail,key),key);

  const listed=await request(pub+"?q="+name+"&categoryId="+active+"&type=internal,external&pageSize=1");
  assert.equal(listed.status,200);assert.equal(listed.body.meta.total,1);
  assert.deepEqual(publicProductListItemDtoSchema.parse(listed.body.data[0]),listed.body.data[0]);
  assert.equal(listed.body.data[0].id,saved.id);
  const spoofed=await request(pub+"?q="+name+"&isActive=false&publicationStatus=DRAFT&catalogEligible=false");
  assert.equal(spoofed.status,200);assert.equal(spoofed.body.meta.total,1);
  assert.equal(spoofed.body.data[0].id,saved.id);
  const latest=must(await request(pub+"/latest"),200);
  assert.equal(latest.id,saved.id);
  const cats=await request("/public/product-categories?q="+name);
  assert.equal(cats.status,200);assert.equal(cats.body.meta.total,1);assert.deepEqual(cats.body.data,[{id:active,name:categories[0].name}]);
  assert.ok(!JSON.stringify(cats.body).includes("PRIVATE_CATEGORY_DESCRIPTION_59"));
  const legacyPublic=await request(pub+"/"+legacy.id);assert.equal(legacyPublic.status,404);
  const live=await record();
  // Every resulting-record update validates the persisted + changed candidate.
  for(const invalid of [{description:"&nbsp;"},{images:[]},{categoryId:null},{categoryId:disabled},{categoryId:deleted},{images:[{...foreign,receipt:undefined}]}]){
    assert.equal((await edit(invalid,published.updatedAt)).status,400,JSON.stringify(invalid));
    assert.deepEqual(await record(),live);
  }
  const kept=must(await edit({name:name+"_renamed",images:[{imageUrl:storedImage.imageUrl,publicId:storedImage.publicId,isPrimary:true}]},published.updatedAt),200);
  assert.equal(kept.description,published.description);assert.equal(kept.images[0].id,initialImageId);
  assert.equal(kept.publishedAt,published.publishedAt);
  const attempts=await Promise.all([edit({name:name+"_concurrent_a"},kept.updatedAt),edit({name:name+"_concurrent_b"},kept.updatedAt)]);
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);
  const current=attempts.find(r=>r.status===200)!.body.data;
  await prisma.productCategory.update({where:{id:categories[0].id},data:{status:false}});
  assert.equal((await request(pub+"/"+saved.id)).status,404);
  assert.equal((await request(pub+"?q="+name)).body.meta.total,0);
  assert.equal((await request(pub+"/latest")).status,404);
  assert.equal((await request("/public/product-categories?q="+name)).body.meta.total,0);
  const hidden=must(await edit({isActive:false},current.updatedAt),200);
  assert.equal(hidden.isActive,false);assert.equal((await edit({isActive:true},hidden.updatedAt)).status,400);
  await prisma.productCategory.update({where:{id:categories[0].id},data:{status:true}});
  const reactivated=must(await edit({isActive:true},hidden.updatedAt),200);
  assert.equal(reactivated.publishedAt,published.publishedAt);
  assert.equal((await request(pub+"/"+saved.id)).status,200);

  const open=await request("/open/products?q="+name+"&type=internal,external","GET",undefined,writer.token);
  assert.equal(open.status,200);
  openProductListResponseSchema.parse(open.body);
  const legacyFeed=open.body.data.find((x:any)=>x.id===legacy.id.toString());
  assert.equal(legacyFeed.type,"internal");assert.equal(legacyFeed.dosageFormId,form.id);assert.deepEqual(legacyFeed.dosageForm.id,form.id);
  assert.equal(legacyFeed.dosageForm.name,form.name);assert.equal(legacyFeed.indication,"Clinical raw note 59");
  assert.equal(legacyFeed.composition,legacy.composition);assert.ok(!Object.hasOwn(legacyFeed,"description")&&!Object.hasOwn(legacyFeed,"catalogEligible"));
  const search=await request("/open/products?q="+encodeURIComponent("Encoded clinical composition 59"),"GET",undefined,writer.token);
  assert.ok(search.body.data.some((x:any)=>x.id===legacy.id.toString()));
  assert.equal((await request("/open/products","GET",undefined,news.token)).status,403);
  assert.equal((await request("/open/products")).status,401);
  const remove=must(await request(admin+"/"+saved.id,"DELETE",undefined,writer.token),200);
  assert.ok(remove.deletedAt);assert.equal((await request(pub+"/"+saved.id)).status,404);
  assert.equal((await request(pub+"?q="+name)).body.meta.total,0);
  assert.deepEqual(await prisma.product.findUniqueOrThrow({where:{id:legacy.id},include:{images:true,warnings:true}}),legacy);
  console.log("PASS explicit general draft/publish/update, receipt actor/identity and sanitizer, optimistic concurrency, resulting-record atomic validation, active category and public allowlist, legacy feed and raw data preserved");
});
