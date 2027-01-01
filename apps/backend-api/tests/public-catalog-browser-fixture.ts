/** Actual local API / synthetic PostgreSQL. No live provider or production access. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { fixtureUser } from "./rbac.fixtures";
import { signSession } from "../src/modules/v1/auth/session";

async function main() {
  const db=new URL(process.env.DATABASE_URL??"");
  assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.RBAC_TEST_DATABASE,"1");assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/catalog66_[a-z0-9_]+$/);
  const admin=await prisma.role.findUniqueOrThrow({where:{name:"admin"}});
  const token=signSession((await fixtureUser([admin])).user,true);
  const [a,b,empty,legacy,hidden]=await Promise.all([
    prisma.productCategory.create({data:{name:"Fixture Equipment",status:true}}),
    prisma.productCategory.create({data:{name:"Fixture Accessories",status:true}}),
    prisma.productCategory.create({data:{name:"Fixture Empty Category",status:true}}),
    prisma.productCategory.create({data:{name:"Fixture Historical Category",status:true}}),
    prisma.productCategory.create({data:{name:"Fixture Hidden Category",status:false}}),
  ]);
  const items=[];
  for(let i=1;i<=8;i++) {
    const name="Fixture General "+String(i).padStart(2,"0");
    items.push(await prisma.product.create({data:{
      name,categoryId:a.id,type:i%2===0?"external":"internal",catalogEligible:true,publicationStatus:"PUBLISHED",publishedAt:new Date(2026,10,i),
      description:encodeURIComponent("<p>General product description "+i+" <strong>reusable equipment</strong></p><script>window.__fixtureLeak=true</script>"),
      indication:"PRIVATE_CLINICAL_FIXTURE_66",composition:"PRIVATE_COMPOSITION_FIXTURE_66",
      images:{create:[{imageUrl:"https://catalog66.invalid/secondary-"+i+".png",publicId:"fixture-secondary-"+i,isPrimary:false,sortOrder:0},{imageUrl:"https://catalog66.invalid/primary-"+i+".png",publicId:"fixture-primary-"+i,isPrimary:true,sortOrder:1}]},
    }}));
  }
  const external=await prisma.product.create({data:{name:"Fixture External Only",categoryId:b.id,type:"external",catalogEligible:true,publicationStatus:"PUBLISHED",publishedAt:new Date("2026-12-01"),description:"<p>General accessory</p>",images:{create:{imageUrl:"https://catalog66.invalid/external.png",publicId:"fixture-external",isPrimary:true}}}});
  const unavailable=await Promise.all([
    prisma.product.create({data:{name:"Fixture Historical Private",categoryId:legacy.id,catalogEligible:false,publicationStatus:"PUBLISHED",publishedAt:new Date(),indication:"PRIVATE_CLINICAL_FIXTURE_66"}}),
    prisma.product.create({data:{name:"Fixture Draft Private",categoryId:a.id,catalogEligible:true,publicationStatus:"DRAFT"}}),
    prisma.product.create({data:{name:"Fixture Disabled Private",categoryId:a.id,catalogEligible:true,isActive:false,publicationStatus:"PUBLISHED",publishedAt:new Date()}}),
    prisma.product.create({data:{name:"Fixture Deleted Private",categoryId:a.id,catalogEligible:true,publicationStatus:"PUBLISHED",publishedAt:new Date(),deletedAt:new Date()}}),
    prisma.product.create({data:{name:"Fixture Category Hidden Private",categoryId:hidden.id,catalogEligible:true,publicationStatus:"PUBLISHED",publishedAt:new Date()}}),
  ]);
  const news=await prisma.news.create({data:{title:"Synthetic Catalog Reader News",slug:"synthetic-catalog-reader-news",publicationStatus:"DRAFT",content:"Synthetic news content",author:"Fixture editor"}});
  await prisma.newsRevision.create({data:{newsId:news.id,version:1,title:news.title,author:news.author,content:news.content,status:"APPROVED",baselineImport:true}});
  await prisma.news.update({where:{id:news.id},data:{publicationStatus:"PUBLISHED",publishedAt:new Date(),liveRevisionVersion:1}});
  await prisma.catalogSettings.update({where:{id:1},data:{showProducts:false}});
  env.PUBLIC_SITE_URL="http://127.0.0.1:8185";
  env.REVALIDATE_SECRET="synthetic-settings-browser-revalidation-secret";
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,"http://127.0.0.1:4185","http://127.0.0.1:5173");
  let productReads=0,categoryReads=0,settingReads=0,purges=0,visibilityFault="",productFault=false,categoryFault=false,expanded:string[]=[];
  const app=createApp();
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url??"/","http://127.0.0.1:8185");const path=url.pathname;
    const json=(status:number,data:unknown)=>{res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":"http://127.0.0.1:5173","Access-Control-Allow-Credentials":"true"});res.end(JSON.stringify(data));};
    if(path==="/__catalog66"&&req.method==="GET")return json(200,{token,categoryA:String(a.id),categoryB:String(b.id),empty:String(empty.id),items:items.map(i=>String(i.id)),external:String(external.id),unavailable:unavailable.map(i=>String(i.id)),productReads,categoryReads,settingReads,purges,expanded});
    if(path==="/__catalog66"&&req.method==="POST"){
      const chunks=[];for await(const chunk of req)chunks.push(chunk);const cmd=JSON.parse(Buffer.concat(chunks).toString());
      visibilityFault=cmd.visibilityFault??"";productFault=Boolean(cmd.productFault);categoryFault=Boolean(cmd.categoryFault);
      if(cmd.expand&&expanded.length===0){
        const categories=await prisma.productCategory.createManyAndReturn({data:Array.from({length:101},(_,i)=>({name:"Fixture Scale "+String(i+1).padStart(3,"0"),status:true}))});
        const rows=await prisma.product.createManyAndReturn({data:categories.map((category,i)=>({name:"Fixture Scale Product "+String(i+1).padStart(3,"0"),categoryId:category.id,catalogEligible:true,publicationStatus:"PUBLISHED" as const,publishedAt:new Date("2026-01-01"),description:"Synthetic general example"}))});
        expanded=rows.map(row=>String(row.id));
      }
      return json(200,{ok:true});
    }
    if(path==="/api/v1/public/catalog-settings"){settingReads++;if(visibilityFault==="unavailable")return json(503,{error:"Synthetic setting outage"});if(visibilityFault==="malformed")return json(200,{data:{showProducts:"true"}});}
    if(path.startsWith("/api/v1/public/products")){productReads++;if(productFault)return json(503,{error:"Synthetic product outage"});}
    if(path==="/api/v1/public/product-categories"){categoryReads++;if(categoryFault)return json(503,{error:"Synthetic category outage"});}
    // Deliberately drop every catalog cache purge to exercise fresh fetching
    // even when revalidation does not succeed. No external network.
    if(path==="/api/revalidate"&&req.method==="POST"){purges++;return json(503,{error:"Synthetic purge failure"});}
    app(req,res);
  });
  server.listen(8185,"127.0.0.1",()=>console.log("Synthetic public catalog API ready"));
  process.on("SIGTERM",()=>server.close(()=>{void prisma.$disconnect().then(()=>process.exit(0));}));
}
void main().catch(error=>{console.error(error);process.exit(1);});
