/** Real API and isolated synthetic PG only. No live storage or provider calls. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { signSession } from "../src/modules/v1/auth/session";

async function main() {
  assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.RBAC_TEST_DATABASE,"1");
  const db=new URL(process.env.DATABASE_URL??"");assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/catalog65_[a-z0-9_]+$/);
  const admin=await prisma.role.findUniqueOrThrow({where:{name:"admin"}});
  const editor=await fixtureRole("category65_editor_"+randomUUID(),["dashboard.view","products.view","products.create","products.update","product_categories.view","product_categories.create","product_categories.update","product_categories.delete","news_categories.view"]);
  const viewer=await fixtureRole("category65_viewer_"+randomUUID(),["dashboard.view","product_categories.view","news_categories.view"]);
  const tokens=(await Promise.all([fixtureUser([admin]),fixtureUser([editor]),fixtureUser([viewer])])).map(({user})=>signSession(user,true));
  const category=await prisma.productCategory.create({data:{name:"Synthetic shared category",status:true}});
  const destination=await prisma.productCategory.create({data:{name:"Synthetic destination",status:true}});
  const news=await prisma.newsCategory.create({data:{name:category.name,slug:"synthetic-shared-category",status:true}});
  const product=await prisma.product.create({data:{name:"Synthetic published catalog item",categoryId:category.id,catalogEligible:true,publicationStatus:"PUBLISHED",publishedAt:new Date(),description:"Synthetic general item",images:{create:{imageUrl:"https://fixture.invalid/category65.png",publicId:"category65-image",isPrimary:true}}}});
  await prisma.catalogSettings.update({where:{id:1},data:{showProducts:false}});
  env.REVALIDATE_SECRET=undefined;env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,"http://127.0.0.1:4185","http://127.0.0.1:5173");
  let catalogReads=0,catalogWrites=0,visibilityReads=0,listFault=false;
  const app=createApp();
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url??"/","http://127.0.0.1:8185").pathname;
    const json=(status:number,data:unknown)=>{res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":"http://127.0.0.1:4185","Access-Control-Allow-Credentials":"true","Access-Control-Allow-Headers":"content-type","Access-Control-Allow-Methods":"GET,POST,PUT,OPTIONS"});res.end(JSON.stringify(data));};
    if(path==="/__catalog65"&&req.method==="GET") return json(200,{tokens,categoryId:String(category.id),destinationId:String(destination.id),newsId:String(news.id),productId:String(product.id),catalogReads,catalogWrites,visibilityReads});
    if(path==="/__catalog65"&&req.method==="POST"){const chunks=[];for await(const chunk of req)chunks.push(chunk);listFault=Boolean(JSON.parse(Buffer.concat(chunks).toString()).listFault);return json(200,{ok:true});}
    if(path==="/api/v1/public/catalog-settings"&&req.method==="GET")visibilityReads++;
    const catalog=path.startsWith("/api/v1/admin/products")||path.startsWith("/api/v1/admin/product-categories");
    if(catalog&&req.method==="GET"){catalogReads++;if(listFault&&path==="/api/v1/admin/product-categories")return json(503,{error:"Synthetic category list outage"});}
    if(catalog&&["POST","PUT","PATCH","DELETE"].includes(req.method??""))catalogWrites++;
    app(req,res);
  });
  server.listen(8185,"127.0.0.1",()=>console.log("Synthetic product category API ready"));
  process.on("SIGTERM",()=>server.close(()=>{void prisma.$disconnect().then(()=>process.exit(0));}));
}
void main().catch(error=>{console.error(error);process.exit(1);});
