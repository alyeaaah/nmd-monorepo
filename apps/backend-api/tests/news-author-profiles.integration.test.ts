import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { signSession } from "../src/modules/v1/auth/session";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { createNewsAuthorSchema, updateNewsAuthorSchema } from "@repo/shared-schema";

test("profile schema requires unique explicit slug and excludes staff data",()=>{
  const good={slug:"same-name",displayName:"Same Name",bio:null,photoUrl:null,isPublic:true};
  assert.equal(createNewsAuthorSchema.safeParse(good).success,true);
  for(const patch of [{slug:"123"},{slug:"../staff"},{displayName:""},{photoUrl:"https://user:pass@example.invalid/a"},{photoUrl:"javascript:alert(1)"},{staffId:randomUUID()}])
    assert.equal(createNewsAuthorSchema.safeParse({...good,...patch}).success,false);
  assert.equal(updateNewsAuthorSchema.safeParse({...good,expectedVersion:0}).success,false,"slug immutable");
});

test("author identities are explicit revision snapshots; public DTO is minimal, immutable byline and deactivation",{
  skip:process.env.RBAC_TEST_DATABASE!=="1",
},async t=>{
  const db=new URL(process.env.DATABASE_URL!);assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/(?:issue79_[a-z0-9_]+|catalog67_[a-f0-9]{10}_suite)$/);
  const origin="http://localhost:5173",oldOrigins=[...env.CORS_ORIGINS],oldPublic=env.PUBLIC_SITE_URL,oldSecret=env.REVALIDATE_SECRET;
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
  let cacheCalls=0;
  const cache=createServer((req,res)=>{if(req.url==="/api/revalidate"&&req.headers["x-revalidate-secret"]==="author-fixture-revalidate-secret-123456"){cacheCalls++;res.writeHead(200).end();}else res.writeHead(403).end();}).listen(0,"127.0.0.1");
  await new Promise<void>(resolve=>cache.once("listening",resolve));
  env.PUBLIC_SITE_URL="http://127.0.0.1:"+(cache.address() as AddressInfo).port;env.REVALIDATE_SECRET="author-fixture-revalidate-secret-123456";
  const api=createApp().listen(0,"127.0.0.1");await new Promise<void>(resolve=>api.once("listening",resolve));
  t.after(async()=>{api.close();cache.close();env.PUBLIC_SITE_URL=oldPublic;env.REVALIDATE_SECRET=oldSecret;env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...oldOrigins);await prisma.$disconnect();});
  const base="http://127.0.0.1:"+(api.address() as AddressInfo).port,tag=randomUUID().slice(0,8);
  const reporterRole=await fixtureRole("author-reporter-"+tag,["news.view","news.create","news.update"]);
  const editorRole=await fixtureRole("author-editor-"+tag,["news.view","news.create","news.update","news.publish"]);
  const reporter=await fixtureUser([reporterRole]),editor=await fixtureUser([editorRole]);
  const cookie=(u:typeof reporter.user,interactive=true)=>"dx_session="+signSession(u,interactive);
  const reporterCookie=cookie(reporter.user),editorCookie=cookie(editor.user);
  const category=await prisma.newsCategory.create({data:{name:"Author "+tag,slug:"author-"+tag}});
  const req=async(path:string,method="GET",data?:unknown,auth?:string)=>{
    const r=await fetch(base+path,{method,headers:{Origin:origin,...(data?{"Content-Type":"application/json"}:{}),...(auth?{Cookie:auth}:{})},body:data?JSON.stringify(data):undefined});
    return {status:r.status,body:await r.json()};
  };
  const authors="/api/v1/admin/news/authors",story="/api/v1/admin/news",pub="/api/v1/public/news";
  const input={slug:"same-"+tag,displayName:"Same "+tag,bio:"Public biography",photoUrl:"https://example.invalid/author.png",isPublic:true};
  const countUsers=await prisma.user.count();
  assert.equal((await req(authors,"POST",input,reporterCookie)).status,403);
  assert.equal((await req(authors,"POST",input,cookie(editor.user,false))).status,403);
  assert.equal((await req(authors,"GET")).status,401);
  const a=await req(authors,"POST",input,editorCookie);
  assert.equal(a.status,201,JSON.stringify(a.body));const first=a.body.data;
  const b=await req(authors,"POST",{...input,slug:"another-"+tag},editorCookie);
  assert.equal(b.status,201,JSON.stringify(b.body));const second=b.body.data;
  assert.notEqual(first.id,second.id);assert.notEqual(first.slug,second.slug);
  assert.equal(first.displayName,second.displayName);
  assert.equal(await prisma.user.count(),countUsers,"no person account created");
  assert.equal((await req(authors,"POST",input,editorCookie)).status,409);
  assert.equal((await req(authors+"?status=all","GET",undefined,reporterCookie)).status,403);
  const search=await req(authors+"?q="+encodeURIComponent(input.displayName),"GET",undefined,reporterCookie);
  assert.equal(search.status,200);assert.deepEqual(search.body.data.map((x:any)=>x.id).sort(),[first.id,second.id].sort());

  const payload={title:"Story "+tag,author:"Forged byline",categoryId:String(category.id),thumbnailUrl:"https://example.invalid/story.jpg",thumbnailAltText:"Synthetic story photo",content:"<p>Public story body</p>"};
  const create=async(label:string,authorProfileId?:string)=>{
    const r=await req(story,"POST",{...payload,title:label+" "+tag,...(authorProfileId?{authorProfileId}:{})},reporterCookie);
    assert.equal(r.status,201,JSON.stringify(r.body));return r.body.data;
  };
  assert.equal((await req(story,"POST",{...payload,authorProfileId:reporter.user.id},reporterCookie)).status,409);
  const linked=await create("Linked author",first.id), other=await create("Other same name",second.id), legacy=await create("Free text");
  assert.equal(linked.author,input.displayName);assert.equal(linked.authorProfile.id,first.id);
  assert.equal(legacy.author,"Forged byline");assert.equal(legacy.authorProfile,null);
  async function publish(id:string,version=1){
    assert.equal((await req(story+"/"+id+"/submit","POST",{newsId:id,version},reporterCookie)).status,200);
    assert.equal((await req(story+"/"+id+"/approve","POST",{newsId:id,version},editorCookie)).status,200);
  }
  assert.equal((await req(pub+"/"+linked.id)).status,404);
  await publish(linked.id);await publish(other.id);await publish(legacy.id);
  const aPublic=(await req(pub+"/"+linked.id)).body.data,bPublic=(await req(pub+"/"+other.id)).body.data;
  assert.deepEqual(aPublic.publicAuthor,{slug:first.slug,displayName:first.displayName,bio:first.bio,photoUrl:first.photoUrl});
  assert.equal(bPublic.publicAuthor.slug,second.slug);assert.equal(aPublic.authorProfile,undefined);
  assert.equal(aPublic.authorProfileId,undefined);assert.equal(aPublic.authorUserId,undefined);assert.equal(aPublic.email,undefined);
  assert.equal((await req(pub+"/slug/"+aPublic.slug)).body.data.publicAuthor.slug,first.slug);
  const list=(await req(pub+"?pageSize=100")).body.data;
  assert.equal(list.find((row:any)=>row.id===linked.id).publicAuthor.slug,first.slug);
  assert.equal(list.find((row:any)=>row.id===linked.id).authorProfile,undefined);
  assert.equal((await req(pub+"/"+legacy.id)).body.data.publicAuthor,undefined);

  // Private reassociation must not rewrite the previously approved live identity.
  const edit=await req(story+"/"+linked.id,"PATCH",{expectedRevisionVersion:1,authorProfileId:second.id},reporterCookie);
  assert.equal(edit.status,200,JSON.stringify(edit.body));assert.equal(edit.body.data.authorProfile.id,second.id);
  assert.equal((await req(pub+"/"+linked.id)).body.data.publicAuthor.slug,first.slug);
  const change={expectedVersion:first.version,displayName:"Renamed "+tag,bio:"New bio",photoUrl:null,isPublic:false};
  assert.equal((await req(authors+"/"+first.id,"PUT",change,reporterCookie)).status,403);
  await sleep(100);
  const before=cacheCalls;
  const inactive=await req(authors+"/"+first.id,"PUT",change,editorCookie);assert.equal(inactive.status,200,JSON.stringify(inactive.body));
  assert.equal(inactive.body.data.slug,first.slug);assert.equal(inactive.body.data.version,first.version+1);
  assert.equal((await req(authors+"/"+first.id,"PUT",change,editorCookie)).status,409);
  for(let i=0;i<50&&cacheCalls<=before;i++)await sleep(20);
  assert.ok(cacheCalls>before,"author update triggers news cache refresh");
  const hidden=(await req(pub+"/"+linked.id)).body.data;
  assert.equal(hidden.author,input.displayName);assert.equal(hidden.publicAuthor,undefined);
  assert.equal(hidden.title,aPublic.title);
  assert.equal((await req(story,"POST",{...payload,authorProfileId:first.id},reporterCookie)).status,409);
  assert.equal((await req(authors+"?q="+first.slug,"GET",undefined,reporterCookie)).body.data.length,0);
  const all=await req(authors+"?q="+first.slug+"&status=all","GET",undefined,editorCookie);
  assert.equal(all.body.data[0].isPublic,false);
  // Editor can clear the relationship explicitly and keep a new free text.
  const clear=await req(story+"/"+linked.id,"PATCH",{expectedRevisionVersion:2,authorProfileId:null,author:"Independent byline"},reporterCookie);
  assert.equal(clear.status,200,JSON.stringify(clear.body));assert.equal(clear.body.data.author,"Independent byline");
  assert.equal(clear.body.data.authorProfile,null);
  assert.equal((await req(pub+"/"+linked.id)).body.data.author,input.displayName);
  assert.equal(await prisma.user.count(),countUsers);
});
