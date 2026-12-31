import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import bcrypt from "bcryptjs";
import { Client } from "pg";
import { newsCategoryInUseErrorSchema } from "@repo/shared-schema";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { newsCategoriesService, lockNewsCategoryForUpdate } from "../src/modules/v1/news-categories/news-categories.service";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

async function until(fn: () => boolean | Promise<boolean>, name: string) {
  for (let tries=0; tries<100; tries++) {
    if (await fn()) return;
    await sleep(30);
  }
  throw Error(`Timed out waiting for ${name}`);
}

test("retirement protects working and live revision references and serializes with concurrent saves", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async t => {
  assert.equal(new URL(process.env.DATABASE_URL ?? "").hostname, "127.0.0.1");
  const roles = await prisma.$queryRaw<{ rolsuper:boolean; rolbypassrls:boolean }[]>`SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname=current_user`;
  assert.deepEqual(roles,[{rolsuper:false,rolbypassrls:false}]);
  const suffix = randomUUID().slice(0,8);
  const monitor = new Client({connectionString:process.env.DATABASE_URL});
  await monitor.connect();
  t.after(async()=>{await monitor.end();});
  const role = await fixtureRole(`retirement_${suffix}`,["news_categories.view","news_categories.create","news_categories.update","news_categories.delete","news.view","news.create","news.update","news.delete","news.publish"]);
  const { user } = await fixtureUser([role]);
  const password = "correct1horse";
  await prisma.user.update({where:{id:user.id},data:{passwordHash:await bcrypt.hash(password,4),emailVerifiedAt:new Date()}});
  const savedOrigins=[...env.CORS_ORIGINS], publicUrl=env.PUBLIC_SITE_URL, secret=env.REVALIDATE_SECRET;
  const origin="http://localhost:5173";
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
  const api=createApp().listen(0,"127.0.0.1");
  await new Promise<void>(r=>api.once("listening",r));
  const base=`http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  let refreshes=0;
  const cache=createServer(async(req,res)=>{
    const chunks=[];for await(const chunk of req) chunks.push(chunk);
    assert.equal(req.url,"/api/revalidate");
    assert.deepEqual(JSON.parse(Buffer.concat(chunks).toString()),{tags:["news"]});
    refreshes++;
    res.writeHead(200).end();
  }).listen(0,"127.0.0.1");
  await new Promise<void>(r=>cache.once("listening",r));
  env.PUBLIC_SITE_URL=`http://127.0.0.1:${(cache.address() as AddressInfo).port}`;
  env.REVALIDATE_SECRET="synthetic-retirement-revalidation-secret";
  t.after(async()=>{
    env.PUBLIC_SITE_URL=publicUrl;env.REVALIDATE_SECRET=secret;
    env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...savedOrigins);
    api.close();cache.close();await prisma.$disconnect();
  });
  let cookie:string|undefined;
  async function http(path:string,method="GET",data?:unknown,authenticated=true) {
    const res=await fetch(base+path,{method,headers:{Origin:origin,...(authenticated&&cookie?{Cookie:cookie}:{}),...(data?{"Content-Type":"application/json"}:{})},body:data?JSON.stringify(data):undefined});
    return {status:res.status,body:await res.json() as any,cookies:res.headers.getSetCookie()};
  }
  const login=await http("/api/v1/auth/login","POST",{email:user.email,password});
  assert.equal(login.status,200);
  cookie=login.cookies.find(x=>x.startsWith("dx_session="))?.split(";")[0];assert.ok(cookie);
  const categories="/api/v1/admin/news/categories", news="/api/v1/admin/news", publicCategories="/api/v1/public/news-categories";
  const section=await newsCategoriesService.create({name:`Retire ${suffix}`});
  const target=await newsCategoriesService.create({name:`Move ${suffix}`});
  const sectionId=String(section.id), targetId=String(target.id);
  const payload={title:`Draft ${suffix}`, categoryId:sectionId};
  const draft=await http(news,"POST",payload);
  assert.equal(draft.status,201,JSON.stringify(draft.body));
  const published=await http(news,"POST",{...payload,title:`Public ${suffix}`,author:"Synthetic editor",content:"<p>Approved story</p>",thumbnailUrl:"https://example.test/cover.jpg",thumbnailAltText:"Cover"});
  assert.equal(published.status,201,JSON.stringify(published.body));
  const draftId=draft.body.data.id as string, publicId=published.body.data.id as string;
  const review=(id:string,action:string,version:number)=>http(`${news}/${id}/${action}`,"POST",{newsId:id,version});
  assert.equal((await review(publicId,"submit",1)).status,200);
  assert.equal((await review(publicId,"approve",1)).status,200);
  await until(()=>refreshes===1,"approval refresh");
  const retire=(method="PATCH")=>http(`${categories}/${sectionId}`,method,method==="DELETE"?undefined:{status:false});
  const checkConflict=async(method:string,count:number)=>{
    const result=await retire(method);
    assert.equal(result.status,409,JSON.stringify(result.body));
    assert.equal(newsCategoryInUseErrorSchema.parse(result.body).referenceCount,count);
    assert.equal(result.body.categoryId,sectionId);
    assert.equal((await http(`${categories}/${sectionId}`)).body.data.status,true);
    assert.equal((await http(`${publicCategories}/${section.slug}`,"GET",undefined,false)).status,200);
  };
  await checkConflict("PATCH",2);await checkConflict("DELETE",2);
  await sleep(100);
  assert.equal(refreshes,1,"failed retirement must not revalidate");
  const refs=await http(`${news}?categoryId=${sectionId}&pageSize=1`);
  assert.equal(refs.body.meta.total,2);
  assert.equal((await http(`${news}?categoryId=${sectionId}&pageSize=1&page=2`)).body.meta.total,2);
  // Move the working revision only; the existing public revision still
  // belongs to the old section and must count and be discoverable in the admin list.
  assert.equal((await http(`${news}/${draftId}`,"PATCH",{categoryId:targetId,expectedRevisionVersion:1})).status,200);
  assert.equal((await http(`${news}/${publicId}`,"PATCH",{categoryId:targetId,expectedRevisionVersion:1})).status,200);
  await checkConflict("PUT",1);await checkConflict("DELETE",1);
  const pending=await http(`${news}?categoryId=${sectionId}`);
  assert.equal(pending.body.meta.total,1);
  assert.equal(pending.body.data[0].id,publicId);
  assert.equal(pending.body.data[0].categoryId,targetId,"list displays working revision, matched live reference");
  assert.equal((await http(`/api/v1/public/news/${publicId}`,"GET",undefined,false)).body.data.categoryId,sectionId);
  assert.equal((await review(publicId,"submit",2)).status,200);
  assert.equal((await review(publicId,"approve",2)).status,200);
  await until(()=>refreshes===2,"second approval refresh");
  assert.equal((await http(`${news}?categoryId=${sectionId}`)).body.meta.total,0);
  assert.equal((await retire()).status,200);
  await until(()=>refreshes===3,"successful deactivation refresh");
  assert.equal((await http(`${publicCategories}/${section.slug}`,"GET",undefined,false)).status,404);
  assert.equal((await retire("DELETE")).status,200);
  await until(()=>refreshes===4,"successful deletion refresh");
  assert.equal((await http(`${categories}/${sectionId}`)).status,404);
  assert.equal((await http(`/api/v1/public/news/${publicId}`,"GET",undefined,false)).body.data.categoryId,targetId);
  assert.equal(await prisma.newsRevision.count({where:{newsId:BigInt(publicId),categoryId:section.id}}),1,"old approved revision preserved");
  assert.equal(await prisma.newsRevision.count({where:{newsId:BigInt(draftId),categoryId:section.id}}),1,"old draft revision preserved");
  assert.equal((await http(news,"POST",{title:"Rejected retired category",categoryId:sectionId})).status,400);

  // Deterministically queue competing real HTTP writes behind a third
  // transaction's category row lock. PostgreSQL lock waits establish order.
  async function race(saveFirst:boolean) {
    const cat=await newsCategoriesService.create({name:`Race ${saveFirst?"save":"retire"} ${suffix}`});
    let unlock!:()=>void, locked!:()=>void;
    const held=new Promise<void>(r=>{unlock=r;});
    const acquired=new Promise<void>(r=>{locked=r;});
    const guard=prisma.$transaction(async tx=>{
      assert.ok(await lockNewsCategoryForUpdate(tx,String(cat.id)));locked();await held;
    },{timeout:12000});
    await acquired;
    const waitForLocks=async(count:number)=>until(async()=>{
      const result=await monitor.query("SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%news_categories%' AND query LIKE '%FOR UPDATE%'");
      return Number(result.rows[0].count)>=count;
    },`${count} category lock waits`);
    // In the retirement-first order, try moving an existing draft rather
    // than just creating another story. Its prior revision must remain intact.
    const moving = saveFirst ? null : await (async()=> {
      // This is executed while the target lock is held, but the draft
      // starts in the independently active target section.
      const result = await http(news,"POST",{title:`Moving draft ${suffix}`,categoryId:targetId});
      assert.equal(result.status,201);
      return result.body.data.id as string;
    })();
    const save=()=>moving
      ? http(`${news}/${moving}`,"PATCH",{categoryId:String(cat.id),expectedRevisionVersion:1})
      : http(news,"POST",{title:`Race story ${suffix} ${saveFirst}`,categoryId:String(cat.id)});
    const deactivate=()=>http(`${categories}/${cat.id}`,"PATCH",{status:false});
    let first:ReturnType<typeof save>|undefined,second:ReturnType<typeof save>|undefined;
    try {
      first=saveFirst?save():deactivate();
      await waitForLocks(1);
      second=saveFirst?deactivate():save();
      await waitForLocks(2);
    } finally {unlock();await guard;}
    assert.ok(first&&second);
    const [a,b]=await Promise.all([first,second]);
    if(saveFirst) {
      assert.equal(a.status,201,JSON.stringify(a.body));assert.equal(b.status,409,JSON.stringify(b.body));
      assert.equal(b.body.referenceCount,1);
      assert.equal((await prisma.newsCategory.findUniqueOrThrow({where:{id:cat.id}})).status,true);
    } else {
      assert.equal(a.status,200,JSON.stringify(a.body));assert.equal(b.status,400,JSON.stringify(b.body));
      assert.equal((await prisma.newsCategory.findUniqueOrThrow({where:{id:cat.id}})).status,false);
      assert.equal((await http(`${news}/${moving}`)).body.data.categoryId,targetId);
      assert.equal(await prisma.newsRevision.count({where:{newsId:BigInt(moving!)}}),1);
    }
  }
  await race(true);await race(false);
});
