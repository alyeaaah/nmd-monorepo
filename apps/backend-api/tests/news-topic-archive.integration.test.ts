import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { signSession } from "../src/modules/v1/auth/session";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

test("public topic archives page approved live revisions, hide unknown/inactive/drafts and withdrawn stories",{
 skip:process.env.RBAC_TEST_DATABASE!=="1",
},async t=>{
 const db=new URL(process.env.DATABASE_URL!);assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/(?:issue92_[a-z0-9_]+|catalog67_[a-f0-9]{10}_suite)$/);
 const origin="http://localhost:5173",old=[...env.CORS_ORIGINS];env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
 const api=createApp().listen(0,"127.0.0.1");await new Promise<void>(r=>api.once("listening",r));
 t.after(async()=>{api.close();env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...old);await prisma.$disconnect();});
 const base="http://127.0.0.1:"+(api.address() as AddressInfo).port,tag=randomUUID().slice(0,8);
 const wr=await fixtureRole("archive-writer-"+tag,["news.view","news.create","news.update"]);
 const ed=await fixtureRole("archive-editor-"+tag,["news.view","news.create","news.update","news.publish"]);
 const writer=await fixtureUser([wr]),editor=await fixtureUser([ed]);
 const wc="dx_session="+signSession(writer.user,true),ec="dx_session="+signSession(editor.user,true);
 const category=await prisma.newsCategory.create({data:{name:"Archive "+tag,slug:"archive-"+tag}});
 async function req(path:string,method="GET",data?:unknown,cookie?:string){
   const r=await fetch(base+path,{method,headers:{Origin:origin,...(data?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});
   return {status:r.status,body:await r.json(),headers:r.headers};
 }
 const topics="/api/v1/admin/news/topics",ad="/api/v1/admin/news",pub="/api/v1/public/news";
 async function createTopic(slug:string,isActive:boolean){
   const r=await req(topics,"POST",{slug,name:"Topic "+slug,isActive},ec);
   assert.equal(r.status,201,JSON.stringify(r.body));return r.body.data;
 }
 const main=await createTopic("main-"+tag,true),overlap=await createTopic("overlap-"+tag,true),
   empty=await createTopic("empty-"+tag,true),inactive=await createTopic("inactive-"+tag,false);
 async function create(label:string,topicIds:string[],live:boolean){
   const r=await req(ad,"POST",{title:label+" "+tag,author:"Synthetic author",topicIds,categoryId:String(category.id),
     thumbnailUrl:"https://example.invalid/cover.jpg",thumbnailAltText:"Synthetic cover",content:"<p>Synthetic article</p>"},wc);
   assert.equal(r.status,201,JSON.stringify(r.body));const id=r.body.data.id;
   if(live){assert.equal((await req(ad+"/"+id+"/submit","POST",{newsId:id,version:1},wc)).status,200);assert.equal((await req(ad+"/"+id+"/approve","POST",{newsId:id,version:1},ec)).status,200);}
   return r.body.data;
 }
 const articles=[];for(let i=0;i<13;i++)articles.push(await create("Published "+i,i%2===0?[main.id,overlap.id,main.id]:[main.id],true));
 const draft=await create("Private draft",[main.id],false),other=await create("Another topic",[overlap.id],true);
 const path=pub+"/topics/"+main.slug,overlapPath=pub+"/topics/"+overlap.slug;
 const page1=await req(path+"?page=1&pageSize=12"),page2=await req(path+"?page=2&pageSize=12");
 assert.equal(page1.status,200);assert.equal(page2.status,200);
 assert.equal(page1.body.meta.total,13);assert.equal(page2.body.meta.total,13);assert.equal(page1.body.data.length,12);assert.equal(page2.body.data.length,1);
 assert.deepEqual(page1.body.topic,{slug:main.slug,name:main.name});
 const ids=[...page1.body.data,...page2.body.data].map((row:any)=>row.id);
 assert.equal(new Set(ids).size,13);assert.deepEqual(new Set(ids),new Set(articles.map(a=>a.id)));
 assert.ok(!ids.includes(draft.id)&&!ids.includes(other.id));
 const dbOrder=(await prisma.$queryRaw<{id:bigint}[]>`
   SELECT n.id FROM public.news n JOIN public.news_revisions r ON r.news_id=n.id AND r.version=n.live_revision_version
   WHERE n.deleted_at IS NULL AND n.publication_status::text='PUBLISHED' AND r.status::text='APPROVED'
   AND EXISTS (SELECT 1 FROM public.news_revision_topics t WHERE t.news_id=r.news_id AND t.version=r.version AND t.topic_id=${main.id}::uuid)
   ORDER BY n.published_at DESC,n.created_at DESC,n.id DESC`).map(x=>String(x.id));
 assert.deepEqual(ids,dbOrder);
 for(const row of [...page1.body.data,...page2.body.data]){
   assert.ok(row.topics.some((t:any)=>t.slug===main.slug));assert.equal(row.topicIds,undefined);
   assert.equal(row.authorUserId,undefined);assert.equal(row.email,undefined);
 }
 for(const key of ["cache-control","cdn-cache-control","vercel-cdn-cache-control"])assert.match(page1.headers.get(key)??"",/no-store/);
 const overlaps=await req(overlapPath);assert.equal(overlaps.body.meta.total,8);assert.equal(new Set(overlaps.body.data.map((row:any)=>row.id)).size,8);
 const emptyResult=await req(pub+"/topics/"+empty.slug);assert.equal(emptyResult.status,200);assert.equal(emptyResult.body.meta.total,0);assert.deepEqual(emptyResult.body.data,[]);
 assert.equal((await req(pub+"/topics/"+inactive.slug)).status,404);
 assert.equal((await req(pub+"/topics/unknown-"+tag)).status,404);
 const eligibility=pub+"/topics/eligibility/check";
 const eligible=await req(eligibility+"?slugs="+[main.slug,main.slug,inactive.slug,overlap.slug].join(","));
 assert.equal(eligible.status,200);assert.deepEqual(eligible.body.data,[main.slug,overlap.slug].sort());
 assert.equal((await req(eligibility+"?slugs="+Array.from({length:11},(_,i)=>"slug-"+i).join(","))).status,400);
 assert.equal((await req(eligibility+"?slugs=../admin")).status,400);
 const staged=page1.body.data[0].id;
 const proposal=await req(ad+"/"+staged,"PATCH",{expectedRevisionVersion:1,topicIds:[empty.id]},wc);
 assert.equal(proposal.status,200);assert.equal((await req(path)).body.meta.total,13);assert.equal((await req(pub+"/topics/"+empty.slug)).body.meta.total,0);
 const listing=await req(pub+"/topics?page=1&pageSize=100");
 assert.equal(listing.status,200);assert.ok(listing.body.data.some((a:any)=>a.slug===main.slug));assert.ok(!listing.body.data.some((a:any)=>a.slug===inactive.slug));
 assert.equal(listing.body.data.some((a:any)=>"id" in a),false);
 const withdraw=page2.body.data[0].id;
 assert.equal((await req(ad+"/"+withdraw+"/withdraw","POST",{newsId:withdraw,expectedRevisionVersion:1,expectedLiveRevisionVersion:1},ec)).status,200);
 const after=await req(path+"?page=2&pageSize=12");assert.equal(after.body.meta.total,12);assert.deepEqual(after.body.data,[]);
 assert.equal((await req(pub+"/"+withdraw)).status,404);
 assert.equal((await req(topics+"/"+main.id,"PUT",{expectedVersion:main.version,name:main.name,isActive:false},ec)).status,200);
 assert.equal((await req(path)).status,404);
 assert.deepEqual((await req(eligibility+"?slugs="+main.slug)).body.data,[]);
 const listAfter=await req(pub+"/topics?page=1&pageSize=100");assert.ok(!listAfter.body.data.some((a:any)=>a.slug===main.slug));
 const article=(await req(pub+"/"+staged)).body.data;assert.ok(article.topics.some((topic:any)=>topic.slug===main.slug));assert.equal(article.topicIds,undefined);
});
