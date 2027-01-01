// Local synthetic storage and real API/DB; never use a live database or provider.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { storageAdapter } from "../src/modules/v1/media/storage-adapter";
import type { UploadResult } from "../src/modules/v1/media/storage-adapter";

async function main() {
  const db = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(process.env.NODE_ENV,"test");
  assert.equal(process.env.RBAC_TEST_DATABASE,"1");
  assert.equal(db.hostname,"127.0.0.1");
  assert.match(db.pathname,/^\/(media12|cover13|media56)_[a-z0-9_]+$/);
  const libraryScenario=db.pathname.startsWith("/media56_");
  const coverScenario=db.pathname.startsWith("/cover13_");
  const origin="http://127.0.0.1:4185", base="http://127.0.0.1:8185";
  const suffix=randomUUID().slice(0,8);
  const writerRole=await fixtureRole("media12_writer_"+suffix,["dashboard.view","news.view","news.create","news.update","news.upload","news_categories.view"]);
  const noUploadRole=await fixtureRole("media12_no_upload_"+suffix,["dashboard.view","news.view","news.create","news.update","news_categories.view"]);
  const staff=await Promise.all([fixtureUser([writerRole]), fixtureUser([noUploadRole])]);
  let categoryId: string | null=null, legacyId: string | null=null, legacySlug: string | null=null;
  if (coverScenario) {
    const publisherRole=await fixtureRole("cover13_publisher_"+suffix,["dashboard.view","news.view","news.update","news.publish","news_categories.view"]);
    staff.push(await fixtureUser([publisherRole]));
    const category=await prisma.newsCategory.create({data:{name:"Synthetic cover section",slug:"cover-section-"+suffix,status:true}});
    categoryId=String(category.id);
    const legacy=await prisma.news.create({data:{
      title:"Legacy cover fixture",slug:"legacy-cover-"+suffix,publicationStatus:"PUBLISHED",publishedAt:new Date("2026-01-01T00:00:00Z"),
      revisions:{create:{version:1,status:"APPROVED",title:"Legacy cover fixture",categoryId:category.id,
        author:"Fixture reporter",thumbnailUrl:"https://assets.fixture.invalid/legacy.png",thumbnailPublicId:"legacy",
        thumbnailAltText:null,thumbnailCredit:null,content:"<p>Legacy article body preserved</p>",metaDescription:"Legacy summary"}},
    }});
    await prisma.news.update({where:{id:legacy.id},data:{liveRevisionVersion:1}});
    legacyId=String(legacy.id);legacySlug=legacy.slug;
    env.PUBLIC_SITE_URL="http://127.0.0.1:5173";
    env.REVALIDATE_SECRET="synthetic-cover-attribution-only-secret";
  }
  if (libraryScenario) {
    const librarian=await fixtureRole("media56_librarian_"+suffix,["dashboard.view","news.view","news.create","news.update","news.upload","news_categories.view","media_assets.view","media_assets.update","media_assets.delete"]);
    const picker=await fixtureRole("media56_picker_"+suffix,["dashboard.view","news.view","news.create","news.update","news_categories.view","media_assets.view"]);
    const mediaOnly=await fixtureRole("media56_media_only_"+suffix,["media_assets.view"]);
    staff.push(await fixtureUser([librarian]),await fixtureUser([picker]),await fixtureUser([mediaOnly]));
  }
  if(db.pathname.startsWith("/media56_gallery61_")) {
    const category=await prisma.newsCategory.create({data:{name:"Synthetic gallery section",slug:"gallery61-"+suffix,status:true}});
    categoryId=String(category.id);
  }
  const password="fixture-only-strong-password1", passwordHash=await bcrypt.hash(password,4);
  await Promise.all(staff.map(({user})=>prisma.user.update({where:{id:user.id},data:{passwordHash,emailVerifiedAt:new Date()}})));
  const credentials=staff.map(({user})=>({email:user.email,password}));
  const app=createApp(), signed=new Set<string>(), stored=new Map<string,Buffer>();
  let corrupt=false, signCount=0, destroyCount=0, failList=false,delayList=false;
  storageAdapter.signDirectUpload=({publicId})=>{
    signed.add(publicId);signCount++;
    return {uploadUrl:base+"/__media12/provider",fields:{public_id:publicId}};
  };
  storageAdapter.findResource=async(publicId):Promise<UploadResult|null>=>{
    const data=stored.get(publicId);
    return data?{publicId,secureUrl:"https://assets.fixture.invalid/"+encodeURIComponent(publicId),format:"png",bytes:data.length}:null;
  };
  storageAdapter.readHead=async(url,length)=>{
    const publicId=decodeURIComponent(new URL(url).pathname.slice(1));
    return stored.get(publicId)!.subarray(0,length);
  };
  storageAdapter.destroy=async(publicId)=>{stored.delete(publicId);destroyCount++};
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url??"/",base).pathname;
    const json=(status:number,data:unknown)=>{
      res.writeHead(status,{"Content-Type":"application/json","Access-Control-Allow-Origin":origin,
        "Access-Control-Allow-Credentials":"true","Access-Control-Allow-Headers":"content-type","Access-Control-Allow-Methods":"GET,POST,OPTIONS"});
      res.end(JSON.stringify(data));
    };
    if(path==="/__media12"&&req.method==="GET")return json(200,{credentials,categoryId,legacyId,legacySlug,signCount,destroyCount,stored:[...stored.keys()]});
    if(path==="/__media12"&&req.method==="POST"){
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const options=JSON.parse(Buffer.concat(chunks).toString());
      corrupt=Boolean(options.corrupt);
      if(libraryScenario){failList=Boolean(options.failList);delayList=Boolean(options.delayList);}
      return json(200,{ok:true});
    }
    if(path==="/__media12/provider"){
      if(req.method==="OPTIONS")return json(204,null);
      try{
        const chunks:Buffer[]=[];for await(const chunk of req)chunks.push(chunk);
        const form=await new Response(Buffer.concat(chunks),{headers:{"Content-Type":String(req.headers["content-type"])}}).formData();
        const publicId=String(form.get("public_id")), file=form.get("file");
        assert.ok(signed.has(publicId));assert.ok(file instanceof File);
        signed.delete(publicId);
        stored.set(publicId,corrupt?Buffer.from("invalid image"):Buffer.from(await file.arrayBuffer()));
        return json(200,{public_id:publicId});
      }catch{return json(400,{error:"Synthetic provider rejected upload"});}
    }
    if(libraryScenario&&path==="/api/v1/admin/media/assets"&&req.method==="GET"){
      if(delayList)await new Promise(resolve=>setTimeout(resolve,1200));
      if(failList)return json(503,{error:"Synthetic media list temporarily unavailable"});
    }
    app(req,res);
  });
  server.listen(8185,"127.0.0.1",()=>console.log("Synthetic media API ready"));
  process.on("SIGTERM",()=>server.close(()=>{void prisma.$disconnect().then(()=>process.exit(0))}));
}
void main().catch(error=>{console.error(error);process.exit(1)});
