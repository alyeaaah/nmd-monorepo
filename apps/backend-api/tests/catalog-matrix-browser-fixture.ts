/** Isolated catalog acceptance fixture. Never start against a live database. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import Busboy from "busboy";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { signSession } from "../src/modules/v1/auth/session";
import { storageAdapter } from "../src/modules/v1/media/storage-adapter";

const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0WQAAAAASUVORK5CYII=","base64");
const jsonString=(value:unknown)=>JSON.stringify(value,(_key,item)=>typeof item==="bigint"?String(item):item);

async function main() {
  const db=new URL(process.env.DATABASE_URL??""),direct=new URL(process.env.DIRECT_URL??"");
  assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.RBAC_TEST_DATABASE,"1");
  for(const url of [db,direct]) {assert.equal(url.hostname,"127.0.0.1");assert.match(url.pathname,/^\/catalog67_[a-z0-9_]+$/);}
  assert.equal(db.pathname,direct.pathname);assert.equal(db.port,direct.port);assert.equal(db.username,"app_role");
  const [runtime]=await prisma.$queryRaw<{current_user:string;rolsuper:boolean;rolbypassrls:boolean}[]> `SELECT current_user,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user`;
  assert.deepEqual(runtime,{current_user:"app_role",rolsuper:false,rolbypassrls:false});
  assert.deepEqual(await prisma.catalogSettings.findMany(),[{id:1,showProducts:false}]);
  const owner=new Client({connectionString:direct.toString()});await owner.connect();
  const suffix=randomUUID().slice(0,8);
  const [adminRole,reviewerRole]=await Promise.all([prisma.role.findUniqueOrThrow({where:{name:"admin"}}),prisma.role.findUniqueOrThrow({where:{name:"publishing_editor"}})]);
  const reporterRole=await fixtureRole("matrix67_reporter_"+suffix,["dashboard.view","news.view","news.create","news.update","news.upload","media_assets.view"]);
  const productRole=await fixtureRole("matrix67_product_"+suffix,["dashboard.view","products.view","products.create","products.update","products.delete","product_categories.view","product_categories.create","product_categories.update","product_categories.delete"]);
  const [admin,reporter,editor,publisher]=await Promise.all([fixtureUser([adminRole]),fixtureUser([reporterRole]),fixtureUser([productRole]),fixtureUser([reviewerRole])]);
  const disabled=process.env.LAUNCH_ROLE_MATRIX==="1" ? await fixtureUser([reporterRole,reviewerRole],"inactive") : null;
  const tokens=Object.fromEntries(Object.entries({admin,reporter,editor,publisher,...(disabled?{disabled}:{})}).map(([k,v])=>[k,signSession(v.user,true)]));
  const category=await prisma.productCategory.create({data:{name:"Matrix product category",status:true}});
  const draftCategory=await prisma.productCategory.create({data:{name:"Matrix draft category",status:true}});
  const newsCategory=await prisma.newsCategory.create({data:{name:"Matrix newsroom section",slug:"matrix-newsroom-section",status:true}});
  const sharedPublicId="matrix67/shared-"+suffix,sharedUrl="https://matrix67.invalid/shared.png";
  const shared=await prisma.mediaAsset.create({data:{provider:"cloudinary",publicId:sharedPublicId,resourceType:"image",url:sharedUrl,format:"png",byteSize:png.length,verified:true,verifiedBy:reporter.user.id,credit:"Synthetic shared image"}});
  const eligible=await prisma.product.create({data:{name:"Matrix approved general product",categoryId:category.id,catalogEligible:true,publicationStatus:"PUBLISHED",publishedAt:new Date("2026-12-01"),description:"<p>Approved general description</p>",images:{create:{imageUrl:sharedUrl,publicId:sharedPublicId,isPrimary:true}}}});
  const draft=await prisma.product.create({data:{name:"Matrix private draft",categoryId:draftCategory.id,catalogEligible:true,publicationStatus:"DRAFT",description:"Synthetic draft"}});
  const inactive=await prisma.product.create({data:{name:"Matrix private inactive",categoryId:category.id,catalogEligible:true,isActive:false,publicationStatus:"PUBLISHED",publishedAt:new Date("2026-12-02"),description:"Synthetic inactive"}});
  const legacy=await prisma.product.create({data:{name:"Matrix historical medicine",categoryId:category.id,catalogEligible:false,publicationStatus:"PUBLISHED",publishedAt:new Date("2026-12-03"),indication:"MATRIX_PRIVATE_LEGACY",composition:"MATRIX_PRIVATE_COMPOSITION",images:{create:{imageUrl:"https://matrix67.invalid/legacy.png",publicId:"matrix67/legacy",isPrimary:true}}}});
  const ids={eligible:String(eligible.id),draft:String(draft.id),inactive:String(inactive.id),legacy:String(legacy.id),category:String(category.id),draftCategory:String(draftCategory.id),newsCategory:String(newsCategory.id),sharedAsset:shared.id,sharedPublicId,sharedUrl};
  env.PUBLIC_SITE_URL="http://127.0.0.1:8185";
  env.REVALIDATE_SECRET="synthetic-catalog67-revalidation-secret";
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,"http://127.0.0.1:4185","http://127.0.0.1:5173");
  const app=createApp();
  let publicCatalogReads=0,adminCatalogReads=0,catalogWrites=0,settingReads=0,purges=0,providerSigns=0,providerUploads=0,providerFinds=0,providerReads=0,providerDeletes=0,settingFault=false,failPurge=false;
  const objects=new Map<string,Buffer>([[sharedPublicId,png]]),signed=new Set<string>();
  storageAdapter.signDirectUpload=({publicId})=>{providerSigns++;signed.add(publicId);return {uploadUrl:"http://127.0.0.1:8185/__provider67/upload",fields:{public_id:publicId}};};
  storageAdapter.findResource=async(publicId)=>{providerFinds++;const value=objects.get(publicId);return value?{publicId,secureUrl:publicId===sharedPublicId?sharedUrl:"https://matrix67.invalid/"+encodeURIComponent(publicId)+".png",format:"png",bytes:value.length,width:1,height:1}:null;};
  storageAdapter.readHead=async(url)=>{providerReads++;const id=url===sharedUrl?sharedPublicId:decodeURIComponent(new URL(url).pathname.slice(1,-4));const value=objects.get(id);if(!value)throw Error("No synthetic object");return value;};
  storageAdapter.upload=async()=>{throw Error("Unexpected direct-to-provider upload; fixture permits signed local uploads only");};
  storageAdapter.destroy=async()=>{providerDeletes++;throw Error("Provider deletion is not allowed in matrix");};

  const stats=()=>({publicCatalogReads,adminCatalogReads,catalogWrites,settingReads,purges,providerSigns,providerUploads,providerFinds,providerReads,providerDeletes});
  async function snapshot(newsId?:string){
    const newsIdValue=newsId&&/^\d+$/.test(newsId)?BigInt(newsId):undefined;
    const products=await prisma.product.findMany({orderBy:{id:"asc"},include:{images:{orderBy:{id:"asc"}},warnings:{orderBy:{id:"asc"}}}});
    const categories=await prisma.productCategory.findMany({orderBy:{id:"asc"}});
    const asset=await prisma.mediaAsset.findUniqueOrThrow({where:{id:shared.id}});
    const news=newsIdValue===undefined?null:await prisma.news.findUnique({where:{id:newsIdValue},include:{revisions:{orderBy:{version:"asc"}}}});
    const uses=newsIdValue===undefined?[]:await prisma.newsMediaReference.findMany({where:{assetId:shared.id,newsId:newsIdValue},orderBy:{id:"asc"}});
    return JSON.parse(jsonString({products,categories,asset,news,uses}));
  }

  const server=createServer(async(req,res)=>{
    const url=new URL(req.url??"/","http://127.0.0.1:8185"),path=url.pathname;
    const json=(status:number,data:unknown)=>{
      res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":"http://127.0.0.1:4185","Access-Control-Allow-Credentials":"true","Access-Control-Allow-Headers":"content-type","Access-Control-Allow-Methods":"GET,POST,PUT,PATCH,DELETE,OPTIONS"});res.end(jsonString(data));
    };
    try {
      if(path==="/__catalog67"&&req.method==="GET")return json(200,{...ids,tokens,...stats()});
      if(path==="/__catalog67/snapshot"&&req.method==="GET")return json(200,await snapshot(url.searchParams.get("newsId")??undefined));
      if(path==="/__catalog67"&&req.method==="POST"){
        const chunks=[];for await(const chunk of req)chunks.push(chunk);const cmd=JSON.parse(Buffer.concat(chunks).toString());
        failPurge=Boolean(cmd.failPurge);
        const nextFault=Boolean(cmd.settingFault);
        if(nextFault!==settingFault){
          // Both URLs were strictly validated before owner connected. This is
          // the disposable fixture DB only, never a shared role mutation in production.
          await owner.query(nextFault?"REVOKE SELECT ON public.catalog_settings FROM app_role":"GRANT SELECT ON public.catalog_settings TO app_role");
          settingFault=nextFault;
        }
        return json(200,{ok:true});
      }
      if(path==="/__provider67/upload"){
        if(req.method==="OPTIONS")return json(200,{});
        if(req.method!=="POST")return json(405,{error:"Synthetic upload requires POST"});
        let id="",file=Buffer.alloc(0);const parser=Busboy({headers:req.headers,limits:{files:1,fileSize:100000}});
        parser.on("field",(name,value)=>{if(name==="public_id")id=value;});
        parser.on("file",(_name,stream)=>{const chunks:Buffer[]=[];stream.on("data",chunk=>chunks.push(chunk));stream.on("end",()=>{file=Buffer.concat(chunks);});});
        parser.on("finish",()=>{if(!signed.has(id)||!file.equals(png))return json(400,{error:"Invalid synthetic upload"});objects.set(id,file);providerUploads++;return json(200,{public_id:id});});
        parser.on("error",()=>json(400,{error:"Bad synthetic multipart"}));req.pipe(parser);return;
      }
      if(path==="/api/v1/public/catalog-settings")settingReads++;
      if(path.startsWith("/api/v1/public/products")||path.startsWith("/api/v1/public/product-categories"))publicCatalogReads++;
      const catalog=path.startsWith("/api/v1/admin/products")||path.startsWith("/api/v1/admin/product-categories")||path.startsWith("/api/v1/admin/dosage-forms")||path==="/api/v1/open/products";
      if(catalog&&req.method==="GET")adminCatalogReads++;
      if(catalog&&["POST","PUT","PATCH","DELETE"].includes(req.method??""))catalogWrites++;
      if(path==="/api/revalidate"&&req.method==="POST"){
        assert.equal(req.headers["x-revalidate-secret"],env.REVALIDATE_SECRET);
        const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=Buffer.concat(chunks);purges++;
        if(failPurge)return json(503,{error:"Synthetic cache failure"});
        const result=await fetch("http://127.0.0.1:5173/api/revalidate",{method:"POST",headers:{"Content-Type":"application/json","x-revalidate-secret":env.REVALIDATE_SECRET!},body,signal:AbortSignal.timeout(5000)});
        return json(result.status,await result.json());
      }
      app(req,res);
    }catch(error){console.error("Synthetic fixture request failed",error instanceof Error?error.message:"unknown");if(!res.headersSent)json(500,{error:"Synthetic fixture failure"});}
  });
  server.listen(8185,"127.0.0.1",()=>console.log("Catalog matrix API ready (isolated app_role)"));
  process.on("SIGTERM",()=>server.close(()=>{void(async()=>{if(settingFault)await owner.query("GRANT SELECT ON public.catalog_settings TO app_role");await owner.end();await prisma.$disconnect();process.exit(0);})()}));
}
void main().catch(error=>{console.error(error instanceof Error?error.message:"Fixture setup failed");process.exit(1);});
