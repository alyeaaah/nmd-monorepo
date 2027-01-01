// Local-only fixture for exact revision preview; no real account or provider.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

async function main() {
  const db = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(process.env.NODE_ENV, "test");
  assert.equal(process.env.RBAC_TEST_DATABASE, "1");
  assert.equal(db.hostname, "127.0.0.1");
  assert.match(db.pathname, /^\/preview50_[a-z0-9_]+$/);
  const suffix = randomUUID().slice(0,8);
  const view = await fixtureRole(`preview50_staff_${suffix}`, ["dashboard.view","news.view","news.create","news.update","news_categories.view"]);
  const publisher = await fixtureRole(`preview50_publisher_${suffix}`, ["dashboard.view","news.view","news.create","news.update","news_categories.view","news.publish"]);
  const unauthorized = await fixtureRole(`preview50_other_${suffix}`, ["dashboard.view"]);
  const users = await Promise.all([fixtureUser([view]),fixtureUser([publisher]),fixtureUser([unauthorized])]);
  // Exact registered synthetic gallery fixture, never contact storage.
  await prisma.mediaAsset.create({data:{provider:"fixture",publicId:"preview50-gallery-"+suffix,resourceType:"image",
    url:"https://preview50.invalid/gallery.svg",format:"svg",byteSize:128,verified:true,verifiedBy:users[0].user.id}});
  const category = await prisma.newsCategory.create({data:{name:"Synthetic Preview Section",slug:`synthetic-preview-${suffix}`,status:true}});
  // Additional fixtures for the reader-gallery browser test only.
  if (db.pathname.startsWith("/preview50_gallery60_")) {
    for (const file of ["gallery-60-first.svg", "gallery-60-second.svg", "gallery-60-missing.svg", "gallery-60-unpublished.svg"]) {
      await prisma.mediaAsset.create({data:{provider:"fixture",publicId:file+"-"+suffix,resourceType:"image",
        url:"https://preview50.invalid/"+file,format:"svg",byteSize:128,verified:true,verifiedBy:users[0].user.id}});
    }
    const legacy = await prisma.news.create({data:{title:"Legacy gallery invalid URL",slug:"legacy-gallery-invalid-url",
      publicationStatus:"PUBLISHED",publishedAt:new Date("2026-01-01"),
      revisions:{create:{version:1,status:"APPROVED",title:"Legacy gallery invalid URL",author:"Synthetic reporter",
        categoryId:category.id,content:"<p>Legacy story body stays readable.</p>",gallery:[{
          url:"https://synthetic:fixture@preview50.invalid/gallery-60-invalid.svg",altText:"Legacy unsafe photo",
          caption:"Legacy gallery caption",credit:"Synthetic photographer",
        }]}}}});
    await prisma.news.update({where:{id:legacy.id},data:{liveRevisionVersion:1}});
  }
  const password = "fixture-only-password1";
  const passwordHash = await bcrypt.hash(password,4);
  await Promise.all(users.map(({user})=>prisma.user.update({where:{id:user.id},data:{passwordHash,emailVerifiedAt:new Date()}})));
  const credentials = users.map(({user})=>({email:user.email,password}));
  // Approvals exercise local revalidation only; preview must never call it.
  env.PUBLIC_SITE_URL = "http://127.0.0.1:8185";
  const fixtureRevalidationSecret = "synthetic-preview-revalidation-secret-53-only";
  env.REVALIDATE_SECRET = fixtureRevalidationSecret;
  const app=createApp();
  let revalidations=0, forwardedRevalidations=0, previews=0, failPreview=false, forwardRevalidation=false, failNextRevalidation=false;
  let cacheFault: "none" | "missing" | "reject" | "timeout" = "none";
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url??"/","http://127.0.0.1:8185").pathname;
    const json=(status:number,data:unknown)=>{
      res.writeHead(status,{"Content-Type":"application/json","Access-Control-Allow-Origin":"http://127.0.0.1:4185","Access-Control-Allow-Credentials":"true","Access-Control-Allow-Headers":"content-type","Access-Control-Allow-Methods":"GET,POST,PUT,OPTIONS"});
      res.end(JSON.stringify(data));
    };
    if(path==="/__preview50" && req.method==="GET") return json(200,{credentials,categoryId:String(category.id),categorySlug:category.slug,revalidations,forwardedRevalidations,previews});
    if(path==="/__preview50" && req.method==="POST") {
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const command=JSON.parse(Buffer.concat(chunks).toString());
      failPreview=Boolean(command.failPreview);
      if (command.enableRealRevalidation === true) forwardRevalidation=true;
      if (command.failNextRevalidation === true) failNextRevalidation=true;
      if (["none","missing","reject","timeout"].includes(command.cacheFault)) {
        cacheFault=command.cacheFault;
        env.REVALIDATE_SECRET=cacheFault==="missing" ? undefined : fixtureRevalidationSecret;
      }
      return json(200,{ok:true});
    }
    if(path==="/api/revalidate"&&req.method==="POST") {
      assert.equal(req.headers["x-revalidate-secret"],env.REVALIDATE_SECRET);
      revalidations++;
      const chunks=[];for await(const chunk of req) chunks.push(chunk);
      const payload=JSON.parse(Buffer.concat(chunks).toString());
      assert.ok(JSON.stringify(payload)==='{"tags":["news"]}' || JSON.stringify(payload)==='{"tags":[]}');
      if(cacheFault==="reject") return json(401,{error:"Synthetic rejected refresh"});
      if(cacheFault==="timeout") {
        // Do not mutate Next after the caller times out.
        setTimeout(()=>{if(!res.destroyed)json(504,{error:"Synthetic timeout"});},6500).unref();
        return;
      }
      if (failNextRevalidation) {
        failNextRevalidation=false;
        return json(503,{error:"Synthetic public cache purge failure"});
      }
      if (forwardRevalidation) {
        // The actual local Next instance, same production revalidate route;
        // never follow an external provider URL.
        try {
          const forwarded=await fetch("http://127.0.0.1:5173/api/revalidate",{
            method:"POST",headers:{"Content-Type":"application/json","x-revalidate-secret":env.REVALIDATE_SECRET!},
            body:JSON.stringify(payload),signal:AbortSignal.timeout(4000),
          });
          const result=await forwarded.json();
          if(forwarded.ok) forwardedRevalidations++;
          return json(forwarded.status,result);
        } catch { return json(502,{error:"Local Next revalidation failed"}); }
      }
      return json(200,{revalidated:true});
    }
    if(/^\/api\/v1\/admin\/news\/\d+\/revisions\/\d+\/preview$/.test(path)&&req.method==="GET") {
      previews++;
      if(failPreview) {res.setHeader("Cache-Control","private, no-store");return json(503,{message:"Synthetic preview load failure"});}
    }
    app(req,res);
  });
  server.listen(8185,"127.0.0.1",()=>console.log("Synthetic private preview API ready"));
  process.on("SIGTERM",()=>server.close(()=>{void prisma.$disconnect().then(()=>process.exit(0));}));
}
void main().catch(error=>{console.error(error);process.exit(1);});
