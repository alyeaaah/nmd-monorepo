import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { newsService } from "../src/modules/v1/news/news.service";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { signSession } from "../src/modules/v1/auth/session";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { createNewsTopicSchema, newsTopicIdsSchema, updateNewsTopicSchema } from "@repo/shared-schema";
import { normalizeTopicName } from "../src/modules/v1/news-topics/news-topics.service";

test("topic validation normalizes identity and assignment IDs",()=>{
  const id=randomUUID();
  assert.deepEqual(newsTopicIdsSchema.parse([id,id]),[id]);
  assert.equal(newsTopicIdsSchema.safeParse(Array.from({length:11},()=>randomUUID())).success,false);
  assert.equal(createNewsTopicSchema.safeParse({name:"Topic",slug:"../topic"}).success,false);
  assert.equal(updateNewsTopicSchema.safeParse({name:"Topic",isActive:true,expectedVersion:0,slug:"changed"}).success,false);
  assert.equal(normalizeTopicName("  Health   NEWS  "),"health news");
});

test("public topics are immutable approved revision snapshots across sections; invalid/deactivated IDs fail closed",{
  skip:process.env.RBAC_TEST_DATABASE!=="1",
},async t=>{
  const db=new URL(process.env.DATABASE_URL!);assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/(?:issue89_[a-z0-9_]+|catalog67_[a-f0-9]{10}_suite)$/);
  const origin="http://localhost:5173",oldOrigins=[...env.CORS_ORIGINS];
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
  const api=createApp().listen(0,"127.0.0.1");await new Promise<void>(resolve=>api.once("listening",resolve));
  t.after(async()=>{api.close();env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...oldOrigins);await prisma.$disconnect();});
  const base="http://127.0.0.1:"+(api.address() as AddressInfo).port,tag=randomUUID().slice(0,8);
  const writer=await fixtureUser([await fixtureRole("topics-writer-"+tag,["news.view","news.create","news.update"])]);
  const editor=await fixtureUser([await fixtureRole("topics-editor-"+tag,["news.view","news.create","news.update","news.publish"])]);
  const wc="dx_session="+signSession(writer.user,true),ec="dx_session="+signSession(editor.user,true);
  const a=await prisma.newsCategory.create({data:{name:"Topic A "+tag,slug:"topic-a-"+tag}});
  const b=await prisma.newsCategory.create({data:{name:"Topic B "+tag,slug:"topic-b-"+tag}});
  const req=async(path:string,method="GET",data?:unknown,cookie?:string)=>{
    const r=await fetch(base+path,{method,headers:{Origin:origin,...(data?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});
    return {status:r.status,body:await r.json()};
  };
  const news="/api/v1/admin/news",topics=news+"/topics",pub="/api/v1/public/news";
  const input={name:"Topic Alpha "+tag,slug:"alpha-"+tag,isActive:true};
  assert.equal((await req(topics,"POST",input,wc)).status,403);
  assert.equal((await req(topics)).status,401);
  assert.equal((await req(topics+"?status=all","GET",undefined,wc)).status,403);
  const first=await req(topics,"POST",input,ec);assert.equal(first.status,201,JSON.stringify(first.body));const alpha=first.body.data;
  const duplicate=await req(topics,"POST",{...input,slug:"dup-"+tag,name:"TOPIC   ALPHA "+tag},ec);assert.equal(duplicate.status,409);
  const second=await req(topics,"POST",{name:"Topic Beta "+tag,slug:"beta-"+tag,isActive:true},ec);assert.equal(second.status,201);const beta=second.body.data;
  const payload={title:"Topics "+tag,author:"Synthetic writer",categoryId:String(a.id),thumbnailUrl:"https://example.invalid/image.jpg",thumbnailAltText:"Synthetic cover",content:"<p>Public article</p>"};
  assert.equal((await req(news,"POST",{...payload,topicIds:[randomUUID()]},wc)).status,409);
  const one=await req(news,"POST",{...payload,topicIds:[alpha.id,beta.id,alpha.id]},wc);assert.equal(one.status,201,JSON.stringify(one.body));
  const two=await req(news,"POST",{...payload,title:"Another "+tag,categoryId:String(b.id),topicIds:[alpha.id]},wc);assert.equal(two.status,201,JSON.stringify(two.body));
  const firstId=one.body.data.id,secondId=two.body.data.id;
  assert.deepEqual(one.body.data.topicIds.sort(),[alpha.id,beta.id].sort());
  async function publish(id:string,version:number){
    const submitted=await req(news+"/"+id+"/submit","POST",{newsId:id,version},wc);assert.equal(submitted.status,200,JSON.stringify(submitted.body));
    const approved=await req(news+"/"+id+"/approve","POST",{newsId:id,version},ec);assert.equal(approved.status,200,JSON.stringify(approved.body));
  }
  await publish(firstId,1);await publish(secondId,1);
  const live=async(id:string)=>(await req(pub+"/"+id)).body.data;
  assert.deepEqual((await live(firstId)).topics,[{slug:alpha.slug,name:alpha.name},{slug:beta.slug,name:beta.name}]);
  assert.equal((await live(firstId)).topicIds,undefined);
  assert.equal((await live(firstId)).categoryId,String(a.id));assert.equal((await live(secondId)).categoryId,String(b.id));
  const proposed=await req(news+"/"+firstId,"PATCH",{expectedRevisionVersion:1,topicIds:[beta.id]},wc);
  assert.equal(proposed.status,200,JSON.stringify(proposed.body));assert.deepEqual(proposed.body.data.topicIds,[beta.id]);
  assert.equal((await live(firstId)).topics.length,2);
  await publish(firstId,2);assert.deepEqual((await live(firstId)).topics,[{slug:beta.slug,name:beta.name}]);
  const staged=await req(news+"/"+firstId,"PATCH",{expectedRevisionVersion:2,topicIds:[alpha.id]},wc);assert.equal(staged.status,200);
  const scheduled=await req(news,"POST",{...payload,title:"Scheduled "+tag,topicIds:[alpha.id]},wc);assert.equal(scheduled.status,201);
  const scheduledId=scheduled.body.data.id;
  assert.equal((await req(news+"/"+scheduledId+"/submit","POST",{newsId:scheduledId,version:1},wc)).status,200);
  const due=new Date(Date.now()+2200);
  const queued=await req(news+"/"+scheduledId+"/schedule","POST",{newsId:scheduledId,version:1,schedule:{scheduledFor:due.toISOString(),sourceTimeZone:"UTC"}},ec);
  assert.equal(queued.status,200,JSON.stringify(queued.body));
  const job=await prisma.newsScheduledRelease.findFirstOrThrow({where:{newsId:BigInt(scheduledId)}});
  const rename=await req(topics+"/"+alpha.id,"PUT",{expectedVersion:alpha.version,name:"Renamed "+tag,isActive:false},ec);assert.equal(rename.status,200,JSON.stringify(rename.body));
  assert.equal(rename.body.data.slug,alpha.slug);
  await sleep(Math.max(0,due.getTime()-Date.now())+150);
  assert.deepEqual(await newsService.runDueSchedule(job.id,BigInt(scheduledId)),{outcome:"failed",code:"ineligible_revision"});
  assert.equal((await req(pub+"/"+scheduledId)).status,404);

  assert.equal((await req(news,"POST",{...payload,topicIds:[alpha.id]},wc)).status,409);
  assert.equal((await req(news+"/"+firstId+"/submit","POST",{newsId:firstId,version:3},wc)).status,200);
  assert.equal((await req(news+"/"+firstId+"/approve","POST",{newsId:firstId,version:3},ec)).status,409);
  assert.deepEqual((await live(secondId)).topics,[{slug:alpha.slug,name:alpha.name}]);
  assert.deepEqual((await live(firstId)).topics,[{slug:beta.slug,name:beta.name}]);
  assert.equal(await prisma.newsRevisionTopic.count({where:{newsId:BigInt(firstId),version:1}}),2);
  const clear=await req(news+"/"+firstId,"PATCH",{expectedRevisionVersion:3,topicIds:[]},wc);assert.equal(clear.status,200);
  await publish(firstId,4);assert.deepEqual((await live(firstId)).topics,[]);
  const list=(await req(pub+"?pageSize=100")).body.data;assert.deepEqual(list.find((row:any)=>row.id===secondId).topics,[{slug:alpha.slug,name:alpha.name}]);
  assert.equal(list.find((row:any)=>row.id===secondId).topicIds,undefined);
});
