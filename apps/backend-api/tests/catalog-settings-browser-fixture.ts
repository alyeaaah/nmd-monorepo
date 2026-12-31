import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { signSession } from "../src/modules/v1/auth/session";

async function main() {
  const db = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(process.env.NODE_ENV, "test");
  assert.equal(process.env.RBAC_TEST_DATABASE, "1");
  assert.equal(db.hostname, "127.0.0.1");
  assert.match(db.pathname, /^\/settings62_[a-z0-9_]+$/);
  // Only synthetic rows in the isolated test database.
  const admin = await prisma.role.findUniqueOrThrow({ where: { name: "admin" } });
  const superadmin = await prisma.role.findUniqueOrThrow({ where: { name: "superadmin" } });
  const other = await fixtureRole("settings62_" + randomUUID(), ["dashboard.view","news.view","roles.view","roles.update"]);
  const users = await Promise.all([fixtureUser([admin]),fixtureUser([superadmin]),fixtureUser([other])]);
  const tokens = users.map(({user}) => signSession(user,true));
  const category = await prisma.productCategory.create({data:{name:"Synthetic catalog category",status:true}});
  const product = await prisma.product.create({data:{name:"Synthetic Settings Product",categoryId:category.id,catalogEligible:true,publicationStatus:"PUBLISHED",publishedAt:new Date(),description:"<p>Synthetic general description</p>", images:{create:{imageUrl:"https://settings.invalid/product.png",publicId:"synthetic-settings-product",isPrimary:true}}}});
  const news = await prisma.news.create({data:{title:"Synthetic Settings News",slug:"synthetic-settings-news",publicationStatus:"DRAFT",content:"Synthetic news content",author:"Fixture editor"}});
  await prisma.newsRevision.create({data:{newsId:news.id,version:1,title:news.title,author:news.author,content:news.content,status:"APPROVED",baselineImport:true}});
  await prisma.news.update({where:{id:news.id},data:{publicationStatus:"PUBLISHED",publishedAt:new Date(),liveRevisionVersion:1}});
  await prisma.catalogSettings.update({where:{id:1},data:{showProducts:false}});
  env.PUBLIC_SITE_URL="http://127.0.0.1:8185";
  env.REVALIDATE_SECRET="synthetic-settings-browser-revalidation-secret";
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,"http://127.0.0.1:4185","http://127.0.0.1:5173");
  const app=createApp();
  let productReads=0,publicReads=0,writes=0,purges=0,failedPublicRead=false,invalidPublicRead=false,failedAdminRead=false,failWrite=false,failPurge=false;
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url??"/","http://127.0.0.1:8185").pathname;
    const json=(status:number, data:unknown)=>{
      res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":"http://127.0.0.1:4185","Access-Control-Allow-Credentials":"true","Access-Control-Allow-Headers":"content-type","Access-Control-Allow-Methods":"GET,POST,PUT,OPTIONS"});
      res.end(JSON.stringify(data));
    };
    if(path==="/__settings62"&&req.method==="GET") return json(200,{tokens,productId:String(product.id),productReads,publicReads,writes,purges});
    if(path==="/__settings62"&&req.method==="POST"){
      const chunks=[];for await(const chunk of req) chunks.push(chunk);
      const cmd=JSON.parse(Buffer.concat(chunks).toString());
      failedPublicRead=Boolean(cmd.failedPublicRead);invalidPublicRead=Boolean(cmd.invalidPublicRead);failedAdminRead=Boolean(cmd.failedAdminRead);failWrite=Boolean(cmd.failWrite);failPurge=Boolean(cmd.failPurge);
      return json(200,{ok:true});
    }
    if(path.startsWith("/api/v1/public/products")||path.startsWith("/api/v1/public/product-categories")) productReads++;
    if(path==="/api/v1/public/catalog-settings"){
      publicReads++;
      if(failedPublicRead) return json(503,{error:"Synthetic unavailable"});
      if(invalidPublicRead) return json(200,{data:{showProducts:"true"}});
    }
    if(path==="/api/v1/admin/catalog-settings"&&req.method==="GET"&&failedAdminRead) return json(503,{error:"Synthetic admin read failure"});
    if(path==="/api/v1/admin/catalog-settings"&&req.method==="PUT"){
      writes++;
      if(failWrite) return json(503,{error:"Synthetic save failure"});
    }
    if(path==="/api/revalidate"&&req.method==="POST"){
      assert.equal(req.headers["x-revalidate-secret"],env.REVALIDATE_SECRET);
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const body=Buffer.concat(chunks);assert.deepEqual(JSON.parse(body.toString()),{tags:["products"]});
      purges++;
      if(failPurge) return json(503,{error:"Synthetic cache failure"});
      try{
        const r=await fetch("http://127.0.0.1:5173/api/revalidate",{method:"POST",headers:{"Content-Type":"application/json","x-revalidate-secret":env.REVALIDATE_SECRET!},body,signal:AbortSignal.timeout(4000)});
        return json(r.status,await r.json());
      }catch{return json(503,{error:"Local cache service unavailable"});}
    }
    app(req,res);
  });
  server.listen(8185,"127.0.0.1",()=>console.log("Synthetic catalog settings API ready"));
  process.on("SIGTERM",()=>server.close(()=>{void prisma.$disconnect().then(()=>process.exit(0));}));
}
void main().catch(err=>{console.error(err);process.exit(1)});
