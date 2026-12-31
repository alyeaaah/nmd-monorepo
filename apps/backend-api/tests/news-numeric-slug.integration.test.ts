import assert from "node:assert/strict";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { newsArticlePath, newsDtoSchema } from "@repo/shared-schema";

test("two numeric titles, explicit numeric slug and legacy ID resolve through actual review and public API", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async t => {
  assert.equal(new URL(process.env.DATABASE_URL ?? "").hostname,"127.0.0.1");
  const origin="http://localhost:5173";
  const savedOrigins=[...env.CORS_ORIGINS], savedSecret=env.REVALIDATE_SECRET;
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
  env.REVALIDATE_SECRET=undefined;
  const api=createApp().listen(0,"127.0.0.1");
  await new Promise<void>(r=>api.once("listening",r));
  const base="http://127.0.0.1:"+(api.address() as AddressInfo).port;
  t.after(async()=>{api.close();env.REVALIDATE_SECRET=savedSecret;env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...savedOrigins);await prisma.$disconnect();});
  const suffix=randomUUID().slice(0,8);
  const reporterRole=await fixtureRole("numeric_reporter_"+suffix,["news.view","news.create","news.update"]);
  const editorRole=await prisma.role.findUniqueOrThrow({where:{name:"publishing_editor"}});
  const reporter=await fixtureUser([reporterRole]), editor=await fixtureUser([editorRole]);
  const password="correct1horse", hash=await bcrypt.hash(password,4);
  async function request(path:string,method="GET",data?:unknown,cookie?:string){
    const res=await fetch(base+path,{method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(data?{"Content-Type":"application/json"}:{})},body:data?JSON.stringify(data):undefined});
    return {status:res.status,body:await res.json() as any,cookies:res.headers.getSetCookie()};
  }
  async function login(user:typeof reporter.user) {
    await prisma.user.update({where:{id:user.id},data:{passwordHash:hash,emailVerifiedAt:new Date()}});
    const res=await request("/api/v1/auth/login","POST",{email:user.email,password});
    assert.equal(res.status,200);const cookie=res.cookies.find(c=>c.startsWith("dx_session="));assert.ok(cookie);return cookie.split(";")[0];
  }
  const reporterCookie=await login(reporter.user), editorCookie=await login(editor.user);
  const category=await prisma.newsCategory.create({data:{name:"Numeric "+suffix,slug:"numeric-"+suffix}});
  const fields={author:"Synthetic reporter",categoryId:String(category.id),content:"<p>Numeric test copy</p>",thumbnailUrl:"https://example.test/cover.jpg",thumbnailAltText:"Synthetic cover"};
  const path="/api/v1/admin/news",pub="/api/v1/public/news";
  async function create(title:string,slug?:string){
    const result=await request(path,"POST",{title,...fields,slug},reporterCookie);assert.equal(result.status,201,JSON.stringify(result.body));return newsDtoSchema.parse(result.body.data);
  }
  async function approve(id:string) {
    assert.equal((await request(path+"/"+id+"/submit","POST",{newsId:id,version:1},reporterCookie)).status,200);
    assert.equal((await request(path+"/"+id+"/approve","POST",{newsId:id,version:1},editorCookie)).status,200);
  }
  const a=await create("2026"), b=await create("2026"), c=await create("Explicit numeric slug","000777777");
  assert.equal(a.slug,"article-2026");assert.equal(b.slug,"article-2026-2");assert.equal(c.slug,"article-000777777");
  assert.notEqual(a.id,b.id);assert.notEqual(a.id,"2026");assert.notEqual(b.id,"2026");
  const long=await create("8".repeat(255)), long2=await create("8".repeat(255));
  assert.ok(long.slug?.startsWith("article-") && long.slug.length===180);
  assert.ok(long2.slug?.endsWith("-2") && long2.slug.length===180);
  // Simulate a different historic record with the exact legacy numeric ID.
  await prisma.news.create({data:{id:2026n,title:"Independent ID 2026",slug:"independent-id-2026",
    author:fields.author,categoryId:category.id,content:fields.content,thumbnailUrl:fields.thumbnailUrl,
    revisions:{create:{version:1,title:"Independent ID 2026",author:fields.author,categoryId:category.id,content:fields.content,thumbnailUrl:fields.thumbnailUrl,thumbnailAltText:fields.thumbnailAltText,authorUserId:reporter.user.id}}}});
  for(const item of [a,b,c]){assert.equal((await request(pub+"/slug/"+item.slug)).status,404);await approve(item.id);}
  await approve("2026");
  for(const item of [a,b,c]){
    const slugRes=await request(pub+"/slug/"+item.slug), idRes=await request(pub+"/"+item.id);
    assert.equal(slugRes.status,200);assert.equal(idRes.status,200);
    assert.equal(slugRes.body.data.id,item.id);assert.deepEqual(idRes.body.data,slugRes.body.data);
    assert.equal(newsArticlePath(slugRes.body.data),"/news/"+item.slug);
  }
  for(const id of ["2026","0002026"]){
    const res=await request(pub+"/"+id);assert.equal(res.status,200);assert.equal(res.body.data.id,"2026");assert.equal(res.body.data.title,"Independent ID 2026");assert.equal(newsArticlePath(res.body.data),"/news/independent-id-2026");
  }
  assert.equal((await request(pub+"/slug/2026")).status,404);
  assert.equal((await request(pub+"/000777777")).status,404,"numeric ID never falls back to an article slug");
  assert.equal((await request(pub+"/9223372036854775808")).status,400);
  assert.equal((await request(pub+"/"+"9".repeat(512))).status,400);
  assert.equal((await request(pub+"/9223372036854775807")).status,404);
  const list=await request(pub+"?categoryId="+category.id+"&pageSize=20");
  const canonical=list.body.data.map(newsArticlePath);
  assert.ok(["/news/article-2026","/news/article-2026-2","/news/article-000777777","/news/independent-id-2026"].every(p=>canonical.includes(p)));
  assert.ok(!canonical.includes("/news/2026"));
  await assert.rejects(prisma.news.create({data:{title:"Invalid numeric slug",slug:"2026"}}));
});
