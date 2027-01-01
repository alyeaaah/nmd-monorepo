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
 assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/issue85_[a-z0-9_]+$/);
 const origin="http://127.0.0.1:5173";env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
 const tag=randomUUID().slice(0,8),base="http://127.0.0.1:8185";
 const writer=await fixtureUser([await fixtureRole("search-ui-writer-"+tag,["news.view","news.create","news.update"])]);
 const editor=await fixtureUser([await fixtureRole("search-ui-editor-"+tag,["news.view","news.create","news.update","news.publish"])]);
 const wc="dx_session="+signSession(writer.user,true),ec="dx_session="+signSession(editor.user,true);
 const category=await prisma.newsCategory.create({data:{name:"Search UI "+tag,slug:"search-ui-"+tag}});
 const other=await prisma.newsCategory.create({data:{name:"Other Search "+tag,slug:"other-search-"+tag}});
 const marker="cafe needle"+tag;
 const admin="/api/v1/admin/news",pub="/api/v1/public/news";
 async function req(path:string,method="GET",data?:unknown,cookie?:string) {
   const r=await fetch(base+path,{method,headers:{Origin:origin,...(data?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});
   return {status:r.status,body:await r.json()};
 }
 let fixture:any;
 const app=express();app.use(express.json({limit:"1mb"}));
 app.get("/__issue85",(_req,res)=>fixture?res.json(fixture):res.status(503).json({ready:false}));
 app.post("/__issue85/action",async(request,res)=>{
   try {
   if(!fixture)return res.status(503).json({ready:false});
   if(request.body.action==="withdraw"){
     const id=fixture.last.id,r=await req(admin+"/"+id+"/withdraw","POST",{newsId:id,expectedRevisionVersion:1,expectedLiveRevisionVersion:1},ec);
     return res.status(r.status).json({ok:r.status===200});
   }
   return res.status(400).json({error:"unsupported fixture action"});
   }catch(error){console.error("fixture action failed",error);return res.status(500).json({error:"fixture action failed"});}
 });
 app.use(createApp());const server=app.listen(8185,"127.0.0.1",()=>console.log("Synthetic search UI API ready"));
 process.on("SIGTERM",()=>server.close(()=>{void prisma.$disconnect().then(()=>process.exit(0));}));
 async function story(label:string,live:boolean,categoryId=category.id){
   const data={title:label+" "+tag,author:"Synthetic writer",categoryId:String(categoryId),
     thumbnailUrl:"https://example.invalid/cover.jpg",thumbnailAltText:"Synthetic cover",metaDescription:"Unrelated summary",
     content:encodeURIComponent("<p>Café needle"+tag+" only in body</p>")};
   const r=await req(admin,"POST",data,wc);assert.equal(r.status,201,JSON.stringify(r.body));const result=r.body.data;
   if(live){assert.equal((await req(admin+"/"+result.id+"/submit","POST",{newsId:result.id,version:1},wc)).status,200);assert.equal((await req(admin+"/"+result.id+"/approve","POST",{newsId:result.id,version:1},ec)).status,200);}
   return result;
 }
 for(let i=1;i<=10;i++)await story("Search result "+i,true);
 const draft=await story("Private draft",false),sibling=await story("Sibling result",true,other.id);
 const q="?q="+encodeURIComponent(marker)+"&categoryId="+String(category.id)+"&pageSize=9&sortBy=publishedAt&sortOrder=desc";
 const firstPage=(await req(pub+q+"&page=1")).body,lastPage=(await req(pub+q+"&page=2")).body;
 assert.equal(firstPage.meta.total,10);assert.equal(lastPage.data.length,1);
 fixture={marker,categoryId:String(category.id),draft,sibling,first:firstPage.data[0],last:lastPage.data[0]};

}
void main().catch(error=>{console.error(error);process.exit(1)});
