// Synthetic loopback fixture. No external video provider calls are made.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import express from "express";
import {createApp} from "../src/app";
import {prisma} from "../src/config/prisma";
import {env} from "../src/config/env";
import {signSession} from "../src/modules/v1/auth/session";
import {fixtureRole,fixtureUser} from "./rbac.fixtures";
async function main(){
 const db=new URL(process.env.DATABASE_URL??"");assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.RBAC_TEST_DATABASE,"1");
 assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/issue93_[a-z0-9_]+$/);
 const origin="http://127.0.0.1:5173",base="http://127.0.0.1:8185";env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
 env.REVALIDATE_SECRET=undefined;
 const tag=randomUUID().slice(0,8);
 const writer=await fixtureUser([await fixtureRole("video-reader-writer-"+tag,["news.view","news.create","news.update"])]);
 const editor=await fixtureUser([await fixtureRole("video-reader-editor-"+tag,["news.view","news.update","news.publish"])]);
 const wc="dx_session="+signSession(writer.user,true),ec="dx_session="+signSession(editor.user,true);
 const category=await prisma.newsCategory.create({data:{name:"Video reader "+tag,slug:"video-reader-"+tag}});
 const asset=await prisma.mediaAsset.create({data:{provider:"fixture",publicId:"reader-poster-"+tag,resourceType:"image",url:"https://assets.fixture.invalid/reader-"+tag+".png",
  format:"png",byteSize:64,verified:true,verifiedBy:writer.user.id}});
 const video={contractVersion:1,provider:"youtube",videoId:"Example1234",poster:{url:asset.url,altText:"Synthetic video poster"},
  captionTrack:{language:"id",verified:true},transcript:"Transcript fixture: readers can understand without playback. "+tag};
 const admin="/api/v1/admin/news";
 let fixture:any;
 const app=express();app.use(express.json({limit:"1mb"}));
 app.get("/__issue93",(_req,res)=>fixture?res.json(fixture):res.status(503).json({ready:false}));app.use(createApp());
 const server=app.listen(8185,"127.0.0.1",()=>console.log("Synthetic public video API ready"));
 process.on("SIGTERM",()=>server.close(()=>{void prisma.$disconnect().then(()=>process.exit(0));}));
 async function req(path:string,method="GET",data?:unknown,cookie?:string){
  const r=await fetch(base+path,{method,headers:{Origin:origin,...(data?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});
  return {status:r.status,body:await r.json()};
 }
 async function story(label:string,v:unknown){
  const r=await req(admin,"POST",{title:label+" "+tag,author:"Synthetic reporter",categoryId:String(category.id),thumbnailUrl:asset.url,thumbnailPublicId:asset.publicId,
    thumbnailAltText:"Synthetic video poster",thumbnailCredit:"Synthetic photographer",content:"<p>Readable article body fixture.</p>",metaDescription:"Fixture news summary",video:v},wc);
  assert.equal(r.status,201,JSON.stringify(r.body));const item=r.body.data;
  assert.equal((await req(admin+"/"+item.id+"/submit","POST",{newsId:item.id,version:1},wc)).status,200);
  assert.equal((await req(admin+"/"+item.id+"/approve","POST",{newsId:item.id,version:1},ec)).status,200);
  return {id:item.id,slug:item.slug,title:item.title};
 }
 const published=await story("Video report",video),text=await story("Text report",null);
 const privateTranscript="UNAPPROVED_PRIVATE_"+tag;
 const pending=await req(admin+"/"+published.id,"PATCH",{expectedRevisionVersion:1,video:{...video,videoId:"Example5678",transcript:privateTranscript}},wc);
 assert.equal(pending.status,200,JSON.stringify(pending.body));
 fixture={published,text,video,privateTranscript,categoryId:String(category.id)};
}
void main().catch(error=>{console.error(error);process.exit(1)});
