import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { signSession } from "../src/modules/v1/auth/session";

test("product taxonomy independent, assignments survive visibility and retirement, stale writes serialize", {skip:process.env.RBAC_TEST_DATABASE!=="1"},async t=>{
  assert.equal(new URL(process.env.DATABASE_URL??"").hostname,"127.0.0.1");
  const prefix="catalog65 "+randomUUID().slice(0,8);
  const old=await prisma.catalogSettings.findUniqueOrThrow({where:{id:1}});
  const revalidate=env.REVALIDATE_SECRET;env.REVALIDATE_SECRET=undefined;
  const editorRole=await fixtureRole(prefix+" editor",["products.view","products.create","products.update","product_categories.view","product_categories.create","product_categories.update","product_categories.delete","news_categories.view","news_categories.create"]);
  const viewerRole=await fixtureRole(prefix+" viewer",["product_categories.view"]);
  const adminRole=await prisma.role.findUniqueOrThrow({where:{name:"admin"}});
  const [editor,viewer,admin]=await Promise.all([fixtureUser([editorRole]),fixtureUser([viewerRole]),fixtureUser([adminRole])]);
  const adminToken=signSession(admin.user,true);
  const server=createApp().listen(0,"127.0.0.1");await new Promise<void>(r=>server.once("listening",r));
  t.after(async()=>{
    await prisma.product.updateMany({where:{name:{startsWith:prefix}},data:{deletedAt:new Date(),isActive:false}});
    await prisma.productCategory.updateMany({where:{name:{startsWith:prefix}},data:{deletedAt:new Date(),status:false}});
    await prisma.newsCategory.updateMany({where:{name:{startsWith:prefix}},data:{deletedAt:new Date(),status:false}});
    await prisma.catalogSettings.update({where:{id:1},data:{showProducts:old.showProducts}});
    env.REVALIDATE_SECRET=revalidate;server.close();await prisma.$disconnect();
  });
  const base="http://127.0.0.1:"+(server.address() as AddressInfo).port+"/api/v1";
  async function request(path:string,method="GET",body?:unknown,token?:string){
    const r=await fetch(base+path,{method,headers:{...(token?{Authorization:"Bearer "+token}:{}),...(body!==undefined?{"Content-Type":"application/json"}:{})},body:body===undefined?undefined:JSON.stringify(body)});
    const text=await r.text();let data:any;try { data=JSON.parse(text); } catch { throw Error(method+" "+path+" returned "+r.status+" non-JSON"); }
    return {status:r.status,body:data};
  }
  const categories="/admin/product-categories";
  const get=(path:string)=>request(path,"GET",undefined,editor.token);
  const create=async(name:string)=>{const r=await request(categories,"POST",{name},editor.token);assert.equal(r.status,201,JSON.stringify(r.body));return r.body.data};
  const set=async(row:any,fields:object,method="PUT")=>request(categories+"/"+row.id,method,{...fields,expectedUpdatedAt:row.updatedAt},editor.token);
  const toggle=async(showProducts:boolean)=>assert.equal((await request("/admin/catalog-settings","PUT",{showProducts},adminToken)).status,200);
  const productOptions=async()=>{const r=await request("/public/product-categories?q="+encodeURIComponent(prefix)+"&type=internal,external");assert.equal(r.status,200);return r.body.data;};
  const newsFilters=()=>request("/public/news-categories?q="+encodeURIComponent(prefix));
  await toggle(true);
  const name=prefix+" shared";
  const news=await request("/admin/news/categories","POST",{name,status:true},editor.token);assert.equal(news.status,201,JSON.stringify(news.body));
  const newsBefore=await newsFilters();assert.equal(newsBefore.status,200);assert.ok(newsBefore.body.data.some((row:any)=>row.name===name));
  const a=await create("  "+name+"  ");assert.equal(a.name,name);
  const b=await create(prefix+" destination"),empty=await create(prefix+" empty"),draftCategory=await create(prefix+" draft"),legacyCategory=await create(prefix+" legacy");
  assert.equal((await request(categories,"POST",{name:name.toUpperCase()},editor.token)).status,409);
  assert.equal((await request(categories,"POST",{name:"   "},editor.token)).status,400);
  assert.equal((await request(categories,"POST",{name:"x".repeat(49)},editor.token)).status,400);
  assert.equal((await request(categories+"/"+a.id,"PUT",{name:prefix+" no version"},editor.token)).status,400);
  assert.equal((await request(categories+"/"+a.id,"PUT",{expectedUpdatedAt:a.updatedAt},editor.token)).status,400);
  const general=await prisma.product.create({data:{name:prefix+" published",categoryId:BigInt(a.id),catalogEligible:true,publicationStatus:"PUBLISHED",publishedAt:new Date("2030-01-01"),description:"General product",images:{create:{imageUrl:"https://fixture.invalid/category65.png",publicId:"category65-"+prefix,isPrimary:true}}}});
  await prisma.product.create({data:{name:prefix+" draft",categoryId:BigInt(draftCategory.id),catalogEligible:true,publicationStatus:"DRAFT"}});
  await prisma.product.create({data:{name:prefix+" legacy",categoryId:BigInt(legacyCategory.id),publicationStatus:"PUBLISHED",publishedAt:new Date("2030-01-01")}});
  assert.deepEqual((await productOptions()).map((r:any)=>r.id),[a.id]);
  assert.ok((await get(categories+"/options?pageSize=100")).body.data.some((r:any)=>r.id===empty.id));
  const change=await request("/admin/products/general/"+general.id,"PUT",{categoryId:b.id,expectedUpdatedAt:general.updatedAt.toISOString()},editor.token);assert.equal(change.status,200,JSON.stringify(change.body));
  assert.equal(change.body.data.categoryId,b.id);
  assert.deepEqual((await productOptions()).map((r:any)=>r.id),[b.id]);
  const rename=await set(b,{name:prefix+" renamed"});assert.equal(rename.status,200);
  assert.equal((await productOptions())[0].name,prefix+" renamed");
  const stale=await set(b,{description:"stale"});assert.equal(stale.status,409);assert.equal(stale.body.code,"CATEGORY_VERSION_CONFLICT");
  assert.equal((await request(categories+"/"+b.id,"PATCH",{status:false,expectedUpdatedAt:rename.body.data.updatedAt},viewer.token)).status,403);
  assert.equal((await request(categories+"/"+b.id,"GET",undefined,viewer.token)).status,200);
  const assignment=async()=> (await prisma.product.findUniqueOrThrow({where:{id:general.id}})).categoryId;
  const deactivate=await set(rename.body.data,{status:false},"PATCH");assert.equal(deactivate.status,200,JSON.stringify(deactivate.body));
  assert.equal(await assignment(),BigInt(b.id));
  assert.deepEqual(await productOptions(),[]);
  assert.equal((await request("/public/products/"+general.id)).status,404);
  assert.equal((await request(categories+"/"+b.id,"DELETE",undefined,editor.token)).status,409);
  assert.equal((await request(categories+"/"+draftCategory.id,"DELETE",undefined,editor.token)).status,409,"draft assignments also protect deletion");
  const rejected=await request("/admin/products/general","POST",{name:prefix+" rejected inactive",categoryId:b.id},editor.token);assert.equal(rejected.status,400);
  const reactivate=await set(deactivate.body.data,{status:true},"PATCH");assert.equal(reactivate.status,200);
  assert.equal((await request("/public/products/"+general.id)).status,200);
  assert.equal(await assignment(),BigInt(b.id));
  const before=(await get(categories+"/"+b.id)).body.data;
  await toggle(false);
  for(const path of [categories,categories+"/options",categories+"/"+b.id,"/public/product-categories"]) {
    const r=await get(path);assert.equal(r.status,404);assert.equal(r.body.code,"CATALOG_UNAVAILABLE");
  }
  assert.equal((await set(before,{name:prefix+" forbidden"})).body.code,"CATALOG_UNAVAILABLE");
  assert.equal((await request(categories+"/"+b.id,"DELETE",undefined,editor.token)).body.code,"CATALOG_UNAVAILABLE");
  assert.equal(await assignment(),BigInt(b.id));assert.deepEqual(await newsFilters(),newsBefore);
  await toggle(true);
  assert.deepEqual((await get(categories+"/"+b.id)).body.data,before);
  assert.equal((await productOptions())[0].id,b.id);assert.deepEqual(await newsFilters(),newsBefore);
  assert.equal(await assignment(),BigInt(b.id));
  assert.equal((await request(categories+"/"+empty.id,"DELETE",undefined,editor.token)).status,200);
  assert.equal((await request("/admin/products/general","POST",{name:prefix+" rejected deleted",categoryId:empty.id},editor.token)).status,400);

  // Concurrent assignment vs deactivation/deletion can serialize either way;
  // neither ordering permits a new assignment to a hidden/deleted category.
  for(const kind of ["deactivate","delete"]){
    const target=await create(prefix+" race "+kind);
    const [assigned,retired]=await Promise.all([
      request("/admin/products/general","POST",{name:prefix+" race "+kind,categoryId:target.id},editor.token),
      kind==="deactivate"?set(target,{status:false},"PATCH"):request(categories+"/"+target.id,"DELETE",undefined,editor.token),
    ]);
    assert.ok([201,400].includes(assigned.status),JSON.stringify(assigned.body));
    if(kind==="deactivate") assert.equal(retired.status,200,JSON.stringify(retired.body));
    else assert.equal(retired.status,assigned.status===201?409:200,JSON.stringify(retired.body));
    if(assigned.status===201) {
      const row=await prisma.product.findUniqueOrThrow({where:{id:BigInt(assigned.body.data.id)}});
      assert.equal(String(row.categoryId),target.id);
    }
    const final=await request("/admin/products/general","POST",{name:prefix+" after "+kind,categoryId:target.id},editor.token);
    if(kind==="deactivate"||retired.status===200) assert.equal(final.status,400);
    else assert.equal(final.status,201);
  }
  console.log("PASS independent product/news taxonomies, public options, version checks, assignment move, deactivate/reactivate, OFF/ON, assigned deletion and concurrent retirement");
});
