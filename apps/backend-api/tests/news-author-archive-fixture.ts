// Local-only SSR/browser scenario; all people and news are synthetic.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { signSession } from "../src/modules/v1/auth/session";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

async function main(){
 const db=new URL(process.env.DATABASE_URL??"");assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.RBAC_TEST_DATABASE,"1");
 assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/issue87_[a-z0-9_]+$/);
 const origin="http://127.0.0.1:5173";env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
 const tag=randomUUID().slice(0,8),base="http://127.0.0.1:8185";
 const writer=await fixtureUser([await fixtureRole("archive-ui-writer-"+tag,["news.view","news.create","news.update"])]);
 const editor=await fixtureUser([await fixtureRole("archive-ui-editor-"+tag,["news.view","news.create","news.update","news.publish"])]);
 const wc="dx_session="+signSession(writer.user,true),ec="dx_session="+signSession(editor.user,true);
 const category=await prisma.newsCategory.create({data:{name:"Archive UI "+tag,slug:"archive-ui-"+tag}});
 const admin="/api/v1/admin/news",authors=admin+"/authors",pub="/api/v1/public/news";
 async function req(path:string,method="GET",data?:unknown,cookie?:string) {
   const r=await fetch(base+path,{method,headers:{Origin:origin,...(data?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});
   return {status:r.status,body:await r.json()};
 }
 let fixture:any;
 const app=express();app.use(express.json({limit:"1mb"}));
 app.get("/__issue87",(_req,res)=>fixture?res.json(fixture):res.status(503).json({ready:false}));
 app.post("/__issue87/action",async(request,res)=>{
   try {
   if(!fixture)return res.status(503).json({ready:false});
   if(request.body.action==="withdraw"){
     const id=fixture.last.id,r=await req(admin+"/"+id+"/withdraw","POST",{newsId:id,expectedRevisionVersion:1,expectedLiveRevisionVersion:1},ec);
     return res.status(r.status).json({ok:r.status===200});
   }
   if(request.body.action==="deactivate"){
     const p=fixture.author,r=await req(authors+"/"+p.id,"PUT",{expectedVersion:p.version,displayName:p.displayName,bio:p.bio,photoUrl:p.photoUrl,isPublic:false},ec);
     return res.status(r.status).json({ok:r.status===200});
   }
   return res.status(400).json({error:"unsupported fixture action"});
   }catch(error){console.error("fixture action failed",error);return res.status(500).json({error:"fixture action failed"});}
 });
 app.use(createApp());const server=app.listen(8185,"127.0.0.1",()=>console.log("Synthetic archive API ready"));
 process.on("SIGTERM",()=>server.close(()=>{void prisma.$disconnect().then(()=>process.exit(0));}));
 async function makeAuthor(label:string,isPublic:boolean){
   const r=await req(authors,"POST",{slug:label+"-"+tag,displayName:"Synthetic author "+label+" "+tag,bio:"Synthetic public biography "+tag,photoUrl:null,isPublic},ec);
   assert.equal(r.status,201,JSON.stringify(r.body));return r.body.data;
 }
 const author=await makeAuthor("main",true),empty=await makeAuthor("empty",true),inactive=await makeAuthor("inactive",false);
 async function story(label:string,live:boolean){
   const r=await req(admin,"POST",{title:label+" "+tag,authorProfileId:author.id,categoryId:String(category.id),thumbnailUrl:"https://example.invalid/cover.jpg",thumbnailAltText:"Synthetic article cover",content:"<p>Public fixture article</p>"},wc);
   assert.equal(r.status,201,JSON.stringify(r.body));const data=r.body.data;
   if(live){assert.equal((await req(admin+"/"+data.id+"/submit","POST",{newsId:data.id,version:1},wc)).status,200);assert.equal((await req(admin+"/"+data.id+"/approve","POST",{newsId:data.id,version:1},ec)).status,200);}
   return data;
 }
 for(let i=1;i<=13;i++)await story("Story "+i,true);
 const draft=await story("Private unpublished story",false);
 const firstPage=(await req(pub+"/authors/"+author.slug+"?page=1&pageSize=12")).body;
 const lastPage=(await req(pub+"/authors/"+author.slug+"?page=2&pageSize=12")).body;
 assert.equal(firstPage.meta.total,13);assert.equal(lastPage.data.length,1);
 fixture={author,empty,inactive,draft,first:firstPage.data[0],last:lastPage.data[0],expectedTitles:firstPage.data.map((r:any)=>r.title)};
}
void main().catch(error=>{console.error(error);process.exit(1)});
