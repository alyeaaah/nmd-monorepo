/** Local synthetic API + fake provider only. No live database/storage calls. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import Busboy from "busboy";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { signSession } from "../src/modules/v1/auth/session";
import { storageAdapter } from "../src/modules/v1/media/storage-adapter";

async function main() {
  const db=new URL(process.env.DATABASE_URL??"");
  assert.equal(process.env.NODE_ENV,"test");
  assert.equal(process.env.RBAC_TEST_DATABASE,"1");
  assert.equal(db.hostname,"127.0.0.1");
  assert.match(db.pathname,/^\/catalog63_[a-z0-9_]+$/);
  const random=randomUUID();
  const admin=await prisma.role.findUniqueOrThrow({where:{name:"admin"}});
  const editorRole=await fixtureRole("catalog63_editor_"+random,["dashboard.view","products.view","products.create","products.update","products.delete","product_categories.view","news.view"]);
  const viewerRole=await fixtureRole("catalog63_viewer_"+random,["dashboard.view","products.view","news.view"]);
  const users=await Promise.all([fixtureUser([admin]),fixtureUser([editorRole]),fixtureUser([viewerRole])]);
  const tokens=users.map(({user})=>signSession(user,true));
  const category=await prisma.productCategory.create({data:{name:"Synthetic general category",status:true}});
  const legacy=await prisma.product.create({data:{name:"Synthetic historical item",categoryId:category.id,type:"external",publicationStatus:"PUBLISHED",publishedAt:new Date(),indication:"LEGACY_PRIVATE_63",composition:"LEGACY_COMPOSITION_63",images:{create:{imageUrl:"https://fixture.invalid/legacy.png",publicId:"legacy-63",isPrimary:true}}}});
  await prisma.catalogSettings.update({where:{id:1},data:{showProducts:false}});
  env.REVALIDATE_SECRET=undefined;
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,"http://127.0.0.1:4185","http://127.0.0.1:5173");
  const app=createApp();
  type Media={bytes:Buffer};
  const objects=new Map<string,Media>(),signed=new Set<string>();
  let catalogReads=0,catalogWrites=0,providerSigns=0,providerUploads=0,providerFinds=0,providerReads=0,providerDeletes=0,visibilityReads=0,visibilityFault=false,listFault=false,failProvider=false;
  storageAdapter.signDirectUpload=({publicId})=>{
    providerSigns++;signed.add(publicId);
    return {uploadUrl:"http://127.0.0.1:8185/__provider63/upload",fields:{public_id:publicId}};
  };
  storageAdapter.findResource=async(publicId)=>{
    providerFinds++;const object=objects.get(publicId);
    return object?{publicId,secureUrl:"https://fixture.invalid/"+encodeURIComponent(publicId)+".png",format:"png",bytes:object.bytes.length,width:1,height:1}:null;
  };
  storageAdapter.readHead=async(url)=>{
    providerReads++;const id=decodeURIComponent(new URL(url).pathname.slice(1,-4));
    const object=objects.get(id);if(!object)throw Error("Missing synthetic upload");
    return object.bytes;
  };
  storageAdapter.destroy=async()=>{providerDeletes++;throw Error("No provider deletion authorized");};
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url??"/","http://127.0.0.1:8185").pathname;
    const json=(status:number,data:unknown)=>{
      res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":"http://127.0.0.1:4185","Access-Control-Allow-Credentials":"true","Access-Control-Allow-Headers":"content-type","Access-Control-Allow-Methods":"GET,POST,PUT,OPTIONS"});
      res.end(JSON.stringify(data));
    };
    if(path==="/__catalog63"&&req.method==="GET") return json(200,{tokens,categoryId:String(category.id),legacyId:String(legacy.id),catalogReads,catalogWrites,providerSigns,providerUploads,providerFinds,providerReads,providerDeletes,visibilityReads});
    if(path==="/__catalog63"&&req.method==="POST"){
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const cmd=JSON.parse(Buffer.concat(chunks).toString());
      visibilityFault=Boolean(cmd.visibilityFault);listFault=Boolean(cmd.listFault);failProvider=Boolean(cmd.failProvider);
      return json(200,{ok:true});
    }
    if(path==="/__provider63/upload"){
      if(req.method==="OPTIONS")return json(200,{});
      if(req.method!=="POST"||failProvider)return json(503,{error:"Synthetic provider upload failed"});
      let id="",file=Buffer.alloc(0);
      const parser=Busboy({headers:req.headers,limits:{files:1,fileSize:100000}});
      parser.on("field",(name,value)=>{if(name==="public_id")id=value;});
      parser.on("file",(_name,stream)=>{const chunks:Buffer[]=[];stream.on("data",chunk=>chunks.push(chunk));stream.on("end",()=>{file=Buffer.concat(chunks);});});
      parser.on("finish",()=>{
        if(!signed.has(id)||!file.length)return json(400,{error:"Invalid synthetic signed upload"});
        objects.set(id,{bytes:file});providerUploads++;return json(200,{public_id:id});
      });
      parser.on("error",()=>json(400,{error:"Invalid multipart"}));
      req.pipe(parser);return;
    }
    if(path==="/api/v1/public/catalog-settings"&&req.method==="GET"){
      visibilityReads++;if(visibilityFault)return json(503,{error:"Synthetic setting outage"});
    }
    const catalog=path.startsWith("/api/v1/admin/products")||path.startsWith("/api/v1/admin/product-categories")||path.startsWith("/api/v1/admin/dosage-forms");
    if(catalog&&req.method==="GET"){catalogReads++;if(listFault&&path==="/api/v1/admin/products")return json(503,{error:"Synthetic list outage"});}
    if(catalog&&["POST","PUT","PATCH","DELETE"].includes(req.method??""))catalogWrites++;
    app(req,res);
  });
  server.listen(8185,"127.0.0.1",()=>console.log("Synthetic general product API and fake provider ready"));
  process.on("SIGTERM",()=>server.close(()=>{void prisma.$disconnect().then(()=>process.exit(0));}));
}
void main().catch(error=>{console.error(error);process.exit(1);});
