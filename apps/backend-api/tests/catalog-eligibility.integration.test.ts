import { enableCatalogForTest } from "./catalog-setting.fixtures";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { publicProductDtoSchema, publicProductListItemDtoSchema, openProductListResponseSchema } from "@repo/shared-schema";

test("general catalog eligibility defaults private and leaves the authorized legacy feed intact", {
  skip:process.env.RBAC_TEST_DATABASE!=="1",
}, async t=>{
  await enableCatalogForTest(t);
  assert.equal(new URL(process.env.DATABASE_URL??"").hostname,"127.0.0.1");
  const [runtime]=await prisma.$queryRaw<{current_user:string;rolsuper:boolean;rolbypassrls:boolean}[]> `SELECT current_user,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user`;
  assert.deepEqual(runtime,{current_user:"app_role",rolsuper:false,rolbypassrls:false});
  const suffix=randomUUID().slice(0,8),prefix="catalog57_"+suffix,origin="http://localhost:5173";
  const role=await fixtureRole(prefix,["products.view","products.create","products.update"]);
  const unrelated=await fixtureRole(prefix+"_other",["news.view"]);
  const editor=await fixtureUser([role]),other=await fixtureUser([unrelated]);
  const category=await Promise.all(["legacy","eligible","disabled","draft","deleted","external"].map(name=>prisma.productCategory.create({data:{name:prefix+"_"+name}})));
  const form=await prisma.dosageForm.create({data:{name:prefix+"_dosage"}});
  const legacy=await prisma.product.create({data:{
    categoryId:category[0].id,name:prefix+" legacy",type:"internal",publicationStatus:"PUBLISHED",publishedAt:new Date("2040-01-02"),
    indication:"RAW_CLINICAL_57",composition:"RAW_COMPOSITION_57",package:"RAW_PACKAGE_57",flavour:"RAW_FLAVOUR_57",atcClassification:"RAW_ATC_57",
    dosageFormId:form.id,dosages:[{id:randomUUID(),label_title:"RAW_DOSAGE_57",description:"RAW_DOSAGE_DESCRIPTION_57"}],
    images:{create:{imageUrl:"https://example.test/clinical57.png",publicId:"fixture-57-legacy",isPrimary:true}},
    warnings:{create:{labelTitle:"RAW_WARNING_57",status:"CONSULT_DOCTOR",description:"RAW_WARNING_DESCRIPTION_57"}},
  }});
  // All synthetic reviewed records deliberately set via fixture DB, never the legacy API.
  const general=await prisma.product.create({data:{
    categoryId:category[1].id,name:prefix+" general",type:"internal",publicationStatus:"PUBLISHED",publishedAt:new Date("2040-01-01"),
    catalogEligible:true,description:"General product description",images:{create:{imageUrl:"https://example.test/general57.png",publicId:"fixture-57-general",isPrimary:true}},
    // A reviewed row may still retain raw historical medicine fields. The
    // public projection must not carry them, even if eligibility is true.
    indication:"RAW_ELIGIBLE_INDICATION_57",composition:"RAW_ELIGIBLE_COMPOSITION_57",dosageFormId:form.id,
    dosages:[{id:randomUUID(),label_title:"RAW_ELIGIBLE_DOSAGE_57",description:"RAW_ELIGIBLE_DOSAGE_DESCRIPTION_57"}],
    warnings:{create:{labelTitle:"RAW_ELIGIBLE_WARNING_57",status:"CONSULT_DOCTOR",description:"RAW_ELIGIBLE_WARNING_BODY_57"}},
  }});
  const disabled=await prisma.product.create({data:{categoryId:category[2].id,name:prefix+" disabled",type:"internal",catalogEligible:true,isActive:false,publicationStatus:"PUBLISHED",publishedAt:new Date("2041-01-01")}});
  const draft=await prisma.product.create({data:{categoryId:category[3].id,name:prefix+" draft",type:"internal",catalogEligible:true,publicationStatus:"DRAFT"}});
  const deleted=await prisma.product.create({data:{categoryId:category[4].id,name:prefix+" deleted",type:"internal",catalogEligible:true,publicationStatus:"PUBLISHED",publishedAt:new Date("2041-01-02"),deletedAt:new Date("2041-01-03")}});
  const external=await prisma.product.create({data:{categoryId:category[5].id,name:prefix+" external",type:"external",catalogEligible:true,description:"External general item",publicationStatus:"PUBLISHED",publishedAt:new Date("2040-01-03")}});
  const oldOrigins=[...env.CORS_ORIGINS];env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
  const server=createApp().listen(0,"127.0.0.1");
  await new Promise<void>(resolve=>server.once("listening",resolve));
  t.after(async()=>{server.close();env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...oldOrigins);await prisma.$disconnect()});
  const base="http://127.0.0.1:"+(server.address() as AddressInfo).port+"/api/v1";
  async function call(path:string,method="GET",body?:unknown,token?:string) {
    const r=await fetch(base+path,{method,headers:{Origin:origin,...(token?{Authorization:"Bearer "+token}:{}),...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});
    return {status:r.status,body:await r.json() as any};
  }
  const publicPath="/public/products",adminPath="/admin/products",query="?q="+prefix+"&type=internal,external";
  assert.equal(legacy.catalogEligible,false);assert.equal(legacy.description,null);
  const raw=(await call(adminPath+"/"+legacy.id,"GET",undefined,editor.token));
  assert.equal(raw.status,200);assert.equal(raw.body.data.catalogEligible,false);assert.equal(raw.body.data.description,null);
  assert.equal(raw.body.data.indication,"RAW_CLINICAL_57");assert.equal(raw.body.data.dosageFormId,form.id);
  const publicList=await call(publicPath+query);
  assert.equal(publicList.status,200);
  assert.equal(publicList.body.meta.total,2);
  assert.deepEqual(new Set(publicList.body.data.map((p:any)=>p.id)),new Set([String(general.id),String(external.id)]));
  assert.ok(publicList.body.data.every((p:any)=>publicProductListItemDtoSchema.safeParse(p).success&&!Object.hasOwn(p,"dosageFormId")&&!Object.hasOwn(p,"catalogEligible")));
  const internal=await call(publicPath+"?q="+prefix+"&type=internal");
  assert.equal(internal.body.meta.total,1);assert.equal(internal.body.data[0].id,String(general.id));
  const page=await call(publicPath+query+"&pageSize=1&page=2");
  assert.equal(page.body.meta.total,2);assert.equal(page.body.data.length,1);
  for(const row of [legacy,disabled,draft,deleted])assert.equal((await call(publicPath+"/"+row.id)).status,404);
  const latest=await call(publicPath+"/latest");
  assert.equal(latest.status,200);assert.equal(latest.body.data.id,String(general.id));
  const one=await call(publicPath+"/"+general.id);
  assert.equal(one.status,200);
  const safe=publicProductDtoSchema.parse(one.body.data);
  assert.equal(safe.description,"General product description");
  assert.equal(safe.images[0].imageUrl,"https://example.test/general57.png");
  for(const key of ["dosageForm","dosageFormId","indication","composition","package","flavour","atcClassification","dosages","warnings","type","catalogEligible","publicationStatus","createdAt","updatedAt","deletedAt"])assert.ok(!Object.hasOwn(safe,key),key);
  assert.deepEqual(Object.keys(safe.images[0]).sort(),["imageUrl","isPrimary","sortOrder"]);
  assert.ok(!JSON.stringify(one.body).includes("RAW_ELIGIBLE"));
  assert.deepEqual(one.body,latest.body);
  const cats=await call("/public/product-categories?q="+prefix+"&type=internal,external");
  assert.equal(cats.status,200);assert.equal(cats.body.meta.total,2);
  assert.deepEqual(new Set(cats.body.data.map((c:any)=>c.id)),new Set([String(category[1].id),String(category[5].id)]));
  const adminList=await call(adminPath+query,"GET",undefined,editor.token);
  assert.equal(adminList.status,200);assert.equal(adminList.body.meta.total,5);
  assert.ok(adminList.body.data.some((p:any)=>p.id===String(legacy.id)&&p.catalogEligible===false));

  // The clinical feed remains separately bearer-authenticated and keeps its
  // published/active/type/search behavior and exact clinical DTO.
  const open="/open/products";
  assert.equal((await call(open+query)).status,401);
  assert.equal((await call(open+query,"GET",undefined,other.token)).status,403);
  const feed=await call(open+query,"GET",undefined,editor.token);
  assert.equal(feed.status,200);assert.equal(feed.body.meta.total,3);
  const parsed=openProductListResponseSchema.parse(feed.body);
  assert.deepEqual(new Set(parsed.data.map(p=>p.id)),new Set([String(general.id),String(external.id),String(legacy.id)]));
  for(const row of feed.body.data) {
    assert.ok(!Object.hasOwn(row,"catalogEligible")&&!Object.hasOwn(row,"description"));
  }
  const legacyFeed=feed.body.data.find((p:any)=>p.id===String(legacy.id));
  assert.equal(legacyFeed.indication,"RAW_CLINICAL_57");
  assert.equal(legacyFeed.composition,"RAW_COMPOSITION_57");assert.equal(legacyFeed.dosageFormId,form.id);
  assert.equal(legacyFeed.type,"internal");assert.equal(legacyFeed.dosageForm.id,form.id);assert.equal(legacyFeed.dosageForm.name,form.name);
  assert.equal(legacyFeed.warnings[0].description,"RAW_WARNING_DESCRIPTION_57");
  const search=await call(open+"?q=RAW_CLINICAL_57&categoryId="+category[0].id,"GET",undefined,editor.token);
  assert.equal(search.status,200);assert.equal(search.body.meta.total,1);
  assert.equal(search.body.data[0].id,String(legacy.id));

  // Existing writes (including publish) cannot supply the reserved flag or
  // description even after the separate general-product flow is implemented.
  const payload={categoryId:String(category[0].id),name:prefix+" new legacy",publicationStatus:"PUBLISHED"};
  assert.equal((await call(adminPath,"POST",{...payload,catalogEligible:true},editor.token)).status,400);
  assert.equal((await call(adminPath,"POST",{...payload,description:"Forged general description"},editor.token)).status,400);
  const created=await call(adminPath,"POST",payload,editor.token);
  assert.equal(created.status,201);assert.equal(created.body.data.catalogEligible,false);
  assert.equal((await call(publicPath+"/"+created.body.data.id)).status,404);
  assert.equal((await call(adminPath+"/"+created.body.data.id,"PUT",{name:prefix+" updated",catalogEligible:true},editor.token)).status,400);
  const publish={categoryId:String(category[0].id),name:prefix+" published",type:"internal",dosageFormId:form.id,indication:"Synthetic clinical indication",composition:"Synthetic clinical composition",package:"Synthetic pack",atcClassification:"Synthetic ATC",images:[{imageUrl:"https://example.test/fixture57.png"}],dosages:[{labelTitle:"Synthetic dosage",description:"Synthetic description"}]};
  assert.equal((await call(adminPath+"/"+created.body.data.id+"/publish","POST",{...publish,catalogEligible:true},editor.token)).status,400);
  const published=await call(adminPath+"/"+created.body.data.id+"/publish","POST",publish,editor.token);
  assert.equal(published.status,200,JSON.stringify(published.body));assert.equal(published.body.data.catalogEligible,false);
  assert.equal((await call(publicPath+"/"+created.body.data.id)).status,404);
  // Updating the synthetic fixture eligibility explicitly changes the public
  // set; the historical raw values and child IDs remain unchanged.
  await prisma.product.update({where:{id:general.id},data:{catalogEligible:false}});
  assert.equal((await call(publicPath+"/"+general.id)).status,404);
  assert.equal((await call(publicPath+"/latest")).status,404);
  const unchanged=await prisma.product.findUniqueOrThrow({where:{id:general.id},include:{warnings:true,images:true}});
  assert.equal(unchanged.indication,"RAW_ELIGIBLE_INDICATION_57");assert.equal(unchanged.warnings.length,1);assert.equal(unchanged.images.length,1);
  console.log("PASS mixed catalog: false by default, explicit synthetic eligible+active+published+nondeleted, public clinical projection safe, category/pagination/detail/latest parity, old authenticated feed unchanged, forged legacy edits rejected");
});
