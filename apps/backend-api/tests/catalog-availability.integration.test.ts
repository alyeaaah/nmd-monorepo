import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, mock } from "node:test";
import type { AddressInfo } from "node:net";
import { Client } from "pg";
import { setTimeout as delay } from "node:timers/promises";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { runInTransaction } from "../src/config/transaction";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { signSession } from "../src/modules/v1/auth/session";
import { storageAdapter } from "../src/modules/v1/media/storage-adapter";
import { assertCatalogWritable, CatalogUnavailableError } from "../src/modules/v1/catalog-settings/catalog-availability";
import { catalogUnavailableResponseSchema, catalogUnavailableResponse, openProductListResponseSchema } from "@repo/shared-schema";

test("all catalog API paths fail closed; editorial flows and settings recover; transactions serialize with OFF", {skip: process.env.RBAC_TEST_DATABASE !== "1"}, async t => {
  const db = new URL(process.env.DATABASE_URL ?? "");
  const direct = new URL(process.env.DIRECT_URL ?? "");
  assert.equal(db.hostname, "127.0.0.1"); assert.equal(direct.hostname, "127.0.0.1");
  assert.equal(db.pathname,direct.pathname);
  const [runtime] = await prisma.$queryRaw<{current_user:string;rolsuper:boolean;rolbypassrls:boolean}[]>`SELECT current_user,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user`;
  assert.deepEqual(runtime,{current_user:"app_role",rolsuper:false,rolbypassrls:false});
  const owner=new Client({connectionString:direct.toString()});await owner.connect();
  assert.deepEqual(await prisma.catalogSettings.findMany(),[{id:1,showProducts:false}]);
  const suffix=randomUUID().slice(0,8);
  const adminRole=await prisma.role.findUniqueOrThrow({where:{name:"admin"}});
  const catalog=await fixtureRole("settings64_catalog_"+suffix,["products.view","products.create","products.update","products.delete","product_categories.view","product_categories.create","product_categories.update","product_categories.delete"]);
  const newsroom=await fixtureRole("settings64_news_"+suffix,["news.view","news.upload","media_assets.view"]);
  const [admin,editor,reporter]=await Promise.all([fixtureUser([adminRole]),fixtureUser([catalog]),fixtureUser([newsroom])]);
  const adminToken=signSession(admin.user,true);
  const priorSecret=env.REVALIDATE_SECRET;env.REVALIDATE_SECRET=undefined;
  const server=createApp().listen(0,"127.0.0.1");
  await new Promise<void>(r=>server.once("listening",r));
  t.after(async()=>{
    mock.restoreAll();
    await owner.query("GRANT SELECT, UPDATE (show_products) ON public.catalog_settings TO app_role");
    await owner.query("INSERT INTO public.catalog_settings (id,show_products) VALUES (1,false) ON CONFLICT (id) DO UPDATE SET show_products=false");
    // Isolate subsequent exact-count/public-latest suites from this synthetic fixture.
    await owner.query("UPDATE public.products SET deleted_at=now(), is_active=false WHERE name LIKE $1",["%"+suffix+"%"]);
    await owner.end();env.REVALIDATE_SECRET=priorSecret;server.close();await prisma.$disconnect();
  });
  const base="http://127.0.0.1:"+(server.address() as AddressInfo).port+"/api/v1";
  type Result={status:number;body:any;headers:Headers};
  async function req(path:string,method="GET",body?:unknown,token?:string,extra:Record<string,string>={}):Promise<Result>{
    const multipart=body instanceof FormData;
    const r=await fetch(base+path,{method,headers:{...(token?{Authorization:"Bearer "+token}:{}),...(body!==undefined&&!multipart?{"Content-Type":"application/json"}:{}),...extra},body:multipart?body:body===undefined?undefined:JSON.stringify(body)});
    return {status:r.status,body:await r.json().catch(()=>null),headers:r.headers};
  }
  function unavailable(r:Result,path:string) {
    assert.equal(r.status,404,path+" "+JSON.stringify(r.body));
    assert.deepEqual(catalogUnavailableResponseSchema.parse(r.body),catalogUnavailableResponse,path);
    assert.equal(r.headers.get("cache-control"),"no-store",path);
  }
  const toggle=async(showProducts:boolean)=>{
    const r=await req("/admin/catalog-settings","PUT",{showProducts},adminToken);
    assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.data.showProducts,showProducts);
    return r;
  };
  const sign=(kind:string,token=editor.token)=>req("/admin/media/direct-uploads","POST",{kind,fileName:kind+"-"+suffix+".png",byteSize:8},token);
  const finish=(kind:string,signed:Result,token=editor.token)=>req("/admin/media/direct-uploads/finalize","POST",{kind,publicId:signed.body.data.publicId,uploadToken:signed.body.data.uploadToken},token);
  const png=Buffer.from([137,80,78,71,13,10,26,10]);
  const signMock=mock.method(storageAdapter,"signDirectUpload",({publicId})=>({ uploadUrl:"http://127.0.0.1:1/synthetic",fields:{public_id:publicId} }));
  const upload=mock.method(storageAdapter,"upload",async ({publicId})=>({publicId,secureUrl:"https://fixture.invalid/"+publicId,format:"png",bytes:8}));
  const find=mock.method(storageAdapter,"findResource",async (publicId:string)=>({publicId,secureUrl:"https://fixture.invalid/"+publicId,format:"png",bytes:8,width:16,height:16}));
  const read=mock.method(storageAdapter,"readHead",async()=>png);
  const destroy=mock.method(storageAdapter,"destroy",async()=>{throw Error("No provider destruction expected");});
  const providerCounts=()=>[signMock.mock.callCount(),upload.mock.callCount(),find.mock.callCount(),read.mock.callCount(),destroy.mock.callCount()];
  const multipart=()=>{const form=new FormData();form.set("file",new Blob([png],{type:"image/png"}),"synthetic.png");return form;};
  const category=await prisma.productCategory.create({data:{name:"Synthetic catalog "+suffix,status:true}});
  const dosage=await prisma.dosageForm.create({data:{name:"Synthetic dosage "+suffix}});
  const product=await prisma.product.create({data:{name:"Synthetic public "+suffix,categoryId:category.id,catalogEligible:true,publicationStatus:"PUBLISHED",publishedAt:new Date("2042-01-01"),description:"Synthetic general catalog",images:{create:{imageUrl:"https://fixture.invalid/catalog.png",publicId:"catalog64-"+suffix,isPrimary:true}}}});
  const legacy=await prisma.product.create({data:{name:"Synthetic legacy "+suffix,categoryId:category.id,dosageFormId:dosage.id,publicationStatus:"PUBLISHED",publishedAt:new Date("2042-01-02"),indication:"RAW_LEGACY_64"}});
  const ids={product:String(product.id),category:String(category.id),dosage:dosage.id,legacy:String(legacy.id)};
  const publicPaths=["/public/products","/public/products/latest","/public/products/"+ids.product,"/public/product-categories"];
  const adminReads=["/admin/products","/admin/products/"+ids.product,"/admin/product-categories","/admin/product-categories/options","/admin/product-categories/"+ids.category,"/admin/dosage-forms","/open/products"];
  const adminWrites:[string,string,unknown?][]=[
    ["/admin/products","POST",{name:"Hidden legacy create"}],
    ["/admin/products/"+ids.legacy,"PUT",{name:"Hidden legacy edit"}],
    ["/admin/products/"+ids.legacy+"/publish","POST",{}],
    ["/admin/products/"+ids.legacy+"/images","POST",{imageUrl:"https://fixture.invalid/new.png"}],
    ["/admin/products/"+ids.legacy,"DELETE"],
    ["/admin/products/general","POST",{name:"Hidden general create"}],
    ["/admin/products/general/"+ids.product,"PUT",{name:"Hidden general edit",expectedUpdatedAt:product.updatedAt.toISOString()}],
    ["/admin/products/general/"+ids.product+"/publish","POST",{expectedUpdatedAt:product.updatedAt.toISOString()}],
    ["/admin/product-categories","POST",{name:"Hidden category"}],
    ["/admin/product-categories/"+ids.category,"PUT",{name:"Hidden category edit"}],
    ["/admin/product-categories/"+ids.category,"PATCH",{status:false}],
    ["/admin/product-categories/"+ids.category,"DELETE"],
    ["/admin/dosage-forms","POST",{name:"Hidden dosage",iconUrl:"https://fixture.invalid/dosage.png"}],
    ["/admin/dosage-forms/"+ids.dosage,"DELETE"],
    ["/admin/media","POST",multipart()],
    ["/admin/media","POST",{}],
  ];
  const snapshot=async()=>({
    counts:await Promise.all([prisma.product.count(),prisma.productCategory.count(),prisma.productImage.count(),prisma.dosageForm.count()]),
    product:await prisma.product.findUnique({where:{id:product.id},include:{images:true}}),
    legacy:await prisma.product.findUnique({where:{id:legacy.id},include:{images:true}}),
    category:await prisma.productCategory.findUnique({where:{id:category.id}}),
    dosage:await prisma.dosageForm.findUnique({where:{id:dosage.id}}),
  });
  const hiddenReads=async()=>{for(const path of publicPaths)unavailable(await req(path),"GET "+path);for(const path of adminReads)unavailable(await req(path,"GET",undefined,editor.token),"GET "+path);};
  const hiddenWrites=async()=>{for(const [path,method,body] of adminWrites)unavailable(await req(path,method,body instanceof FormData?multipart():body,editor.token),method+" "+path);for(const kind of ["product-image","dosage-form-icon"])unavailable(await sign(kind),kind);};
  const authStillProtected=async()=>{for(const path of adminReads){assert.equal((await req(path)).status,401,path);assert.equal((await req(path,"GET",undefined,reporter.token)).status,403,path);}};
  const baseline=await snapshot(), zero=providerCounts();
  await hiddenReads();await hiddenWrites();await authStillProtected();
  assert.deepEqual(providerCounts(),zero);assert.deepEqual(await snapshot(),baseline);
  await assert.rejects(runInTransaction(assertCatalogWritable),CatalogUnavailableError);
  assert.equal((await req("/admin/catalog-settings","GET",undefined,adminToken)).body.data.showProducts,false);
  assert.equal((await req("/auth/me","GET",undefined,reporter.token)).status,200);
  const news=await sign("news-image",reporter.token);assert.equal(news.status,201);
  const editorial=await finish("news-image",news,reporter.token);assert.equal(editorial.status,201,JSON.stringify(editorial.body));
  const asset=editorial.body.data.assetId;
  assert.equal((await req("/admin/media/assets","GET",undefined,reporter.token)).status,200);
  assert.equal((await req("/admin/media/assets/"+asset+"/usage","GET",undefined,reporter.token)).status,200);
  console.log("PASS OFF all catalog routes, no mutation or provider activity, newsroom and settings independent");

  await toggle(true);
  for(const path of [...publicPaths,...adminReads]){
    const r=await req(path,"GET",undefined,adminReads.includes(path)?editor.token:undefined);
    assert.equal(r.status,200,path);assert.equal(r.headers.get("cache-control"),"no-store",path);
  }
  const warm=await req("/public/products/"+ids.product);
  assert.equal(warm.body.data.name,product.name);
  assert.equal((await req("/public/products/"+ids.legacy)).status,404);
  const open=await req("/open/products?q="+encodeURIComponent(legacy.name),"GET",undefined,editor.token);
  assert.ok(openProductListResponseSchema.parse(open.body).data.some(row=>row.id===ids.legacy));
  const warmEtag=warm.headers.get("etag")??"";
  const signedProduct=await sign("product-image"),signedDosage=await sign("dosage-form-icon");
  assert.equal(signedProduct.status,201);assert.equal(signedDosage.status,201);
  assert.equal((await req("/admin/media","POST",multipart(),editor.token)).status,201);
  const draft=await req("/admin/products/general","POST",{name:"Synthetic general draft "+suffix},editor.token);
  assert.equal(draft.status,201,JSON.stringify(draft.body));
  const category2=await req("/admin/product-categories","POST",{name:"Synthetic disposable "+suffix},editor.token);
  assert.equal(category2.status,201,JSON.stringify(category2.body));
  const category2Path="/admin/product-categories/"+category2.body.data.id;
  assert.equal((await req(category2Path,"PATCH",{status:false,expectedUpdatedAt:category2.body.data.updatedAt},editor.token)).status,200);
  assert.equal((await req(category2Path,"DELETE",undefined,editor.token)).status,200);
  const dosage2=await req("/admin/dosage-forms","POST",{name:"Synthetic disposable "+suffix,iconUrl:"https://fixture.invalid/icon.png"},editor.token);
  assert.equal(dosage2.status,201,JSON.stringify(dosage2.body));
  assert.equal((await req("/admin/dosage-forms/"+dosage2.body.data.id,"DELETE",undefined,editor.token)).status,200);
  await authStillProtected();
  await toggle(false);
  const offSnapshot=await snapshot(),offCalls=providerCounts();
  unavailable(await req("/public/products/"+ids.product,"GET",undefined,undefined,{"If-None-Match":warmEtag}),"previously warmed detail");
  await hiddenReads();await hiddenWrites();
  unavailable(await finish("product-image",signedProduct),"product signed ON finalized OFF");
  unavailable(await finish("dosage-form-icon",signedDosage),"dosage signed ON finalized OFF");
  const forged=await finish("news-image",signedProduct,reporter.token);
  assert.equal(forged.status,400,"kind spoof cannot reach provider");
  assert.equal((await sign("__proto__")).status,400);
  assert.deepEqual(providerCounts(),offCalls);assert.deepEqual(await snapshot(),offSnapshot);
  console.log("PASS ON→OFF cache link, sign/finalize boundary for product & dosage, no lookup/cleanup or spoof bypass");

  // Real setting-read failure while persisted true: no stale allowed result.
  await toggle(true);
  const failureCalls=providerCounts(),failureSnapshot=await snapshot();
  await owner.query("REVOKE SELECT ON public.catalog_settings FROM app_role");
  await hiddenReads();await hiddenWrites();unavailable(await finish("product-image",signedProduct),"lookup failure");
  assert.deepEqual(providerCounts(),failureCalls);assert.deepEqual(await snapshot(),failureSnapshot);
  const newNews=await sign("news-image",reporter.token);assert.equal(newNews.status,201);
  assert.equal((await finish("news-image",newNews,reporter.token)).status,201);
  assert.equal((await req("/admin/media/assets/"+asset+"/usage","GET",undefined,reporter.token)).status,200);
  await owner.query("GRANT SELECT ON public.catalog_settings TO app_role");
  const actualFind=prisma.catalogSettings.findUnique;
  try {
    prisma.catalogSettings.findUnique=(async()=>({showProducts:"true"})) as never;
    unavailable(await req("/public/products"),"malformed non-boolean");
  } finally { prisma.catalogSettings.findUnique=actualFind; }
  await owner.query("DELETE FROM public.catalog_settings WHERE id=1");
  unavailable(await req("/public/products"),"missing singleton");
  await owner.query("INSERT INTO public.catalog_settings (id,show_products) VALUES (1,true)");
  assert.equal((await req("/public/products/"+ids.product)).status,200);
  assert.equal((await finish("product-image",signedProduct)).status,201);
  assert.equal((await finish("dosage-form-icon",signedDosage)).status,201);
  console.log("PASS revoked SELECT/malformed/missing setting fail closed; editorial media remains usable and recovery works");

  // Test the actual row lock with a short database-only transaction and
  // a concurrent administrative OFF. It must not commit until the writer ends.
  let enter!:()=>void,release!:()=>void;
  const admitted=new Promise<void>(r=>{enter=r}), unblock=new Promise<void>(r=>{release=r});
  const writer=runInTransaction(async tx=>{
    await assertCatalogWritable(tx);
    await tx.product.update({where:{id:product.id},data:{description:"Admitted before OFF"}});
    enter();await unblock;
  });
  await admitted;
  let toggled=false;
  const pending=toggle(false).then(()=>{toggled=true;});
  try { await delay(150); assert.equal(toggled,false,"OFF waits for the DB-only writer"); }
  finally { release(); }
  await writer;await pending;
  assert.equal((await prisma.product.findUniqueOrThrow({where:{id:product.id}})).description,"Admitted before OFF");
  const after=await snapshot();
  await hiddenWrites();assert.deepEqual(await snapshot(),after);
  await assert.rejects(runInTransaction(assertCatalogWritable),CatalogUnavailableError);
  console.log("PASS database mutation row lock serializes with OFF; no later catalog write");
});
