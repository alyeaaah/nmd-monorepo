// Local-only synthetic provider/browser fixture; never use a hosted database.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import express from "express";
import cors from "cors";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { createNewsSuggestionsRouter } from "../src/modules/v1/news/news-suggestions.router";
import { createNewsSuggestionService } from "../src/modules/v1/news/news-suggestions.service";
import { createDraftGenerator, type DraftProvider } from "../src/lib/draft-generator";
import { requireTrustedOriginForCookieAuth, signSession } from "../src/modules/v1/auth/session";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

async function main(){
  const db=new URL(process.env.DATABASE_URL??"");
  assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.RBAC_TEST_DATABASE,"1");
  assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/issue(?:101|83)_[a-z0-9_]+$/);
  const origin="http://127.0.0.1:4185";env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
  const tag=randomUUID().slice(0,8);
  const perms=["dashboard.view","news.view","news.create","news.update","news_categories.view"];
  const writerRole=await fixtureRole("ai-ui-writer-"+tag,[...perms,"news.generate"]);
  const manualRole=await fixtureRole("ai-ui-manual-"+tag,perms);
  const reviewerRole=await fixtureRole("ai-ui-reviewer-"+tag,[...perms,"news.publish"]);
  const generateOnlyRole=await fixtureRole("ai-review-generate-"+tag,["dashboard.view","news.view","news.generate"]);
  const users=await Promise.all([fixtureUser([writerRole]),fixtureUser([manualRole]),fixtureUser([reviewerRole]),fixtureUser([generateOnlyRole])]);
  const password="fixture-only-strong-password1";
  const passwordHash=await bcrypt.hash(password,4);
  await Promise.all(users.map(({user})=>prisma.user.update({where:{id:user.id},data:{passwordHash,emailVerifiedAt:new Date()}})));
  const credentials=users.map(({user})=>({email:user.email,password}));
  const serviceToken=signSession(users[2].user,false);
  const reviewerId=users[2].user.id;
  const category=await prisma.newsCategory.create({data:{name:"UI Test "+tag,slug:"ui-test-"+tag}});
  let calls=0;let mode="normal";
  const provider:DraftProvider={async generate({input}){
    calls++;
    if(mode==="slow")await new Promise(resolve=>setTimeout(resolve,2000));
    if(mode==="error")return {status:429};
    const result:Record<string,unknown>={sourceIds:input.sources.map(source=>source.id)};
    if(input.fields.includes("title"))result.title="AI headline";
    if(input.fields.includes("summary"))result.summary="AI summary";
    if(input.fields.includes("body"))result.body="Unsupported quote: \"Everyone is cured by fixture water.\"\nSynthetic factual paragraph.";
    return {status:200,json:JSON.stringify(result)};
  }};
  const service=createNewsSuggestionService({providerName:"fake-ui-"+tag,model:"fixture",hashSecret:"synthetic-hash-secret-for-tests-only",
    monthlyBudgetMicros:100000n,reservationMicros:1000n,maxRequestsPerMinute:20,maxInputBytes:24000,
    generate:createDraftGenerator(provider,{AI_DRAFT_ENABLED:"true",AI_DRAFT_MODEL:"fixture",AI_DRAFT_TIMEOUT_MS:"5000"},()=>{})});
  const app=express();
  app.use(cors({origin,credentials:true}));
  app.use(express.json({limit:"1mb"}));
  app.get("/__issue101",(_req,res)=>res.json({credentials,categoryId:String(category.id),calls,serviceToken,reviewerId}));
  app.get("/__issue101/decision/:id",async(req,res)=>{const data=await prisma.newsReviewDecision.findMany({where:{newsId:BigInt(req.params.id)},select:{version:true,outcome:true,actorId:true,aiEvidenceReviewed:true,decidedAt:true},orderBy:{version:"asc"}});res.json({data});});
  app.post("/__issue101",async(req,res)=>{
    const nextMode=String(req.body.mode);
    if(nextMode==="schedule-lost-permission"){
      await prisma.rolePermission.deleteMany({where:{roleId:reviewerRole.id,permissionCode:"news.publish"}});
    }else if(mode==="schedule-lost-permission"){
      await prisma.rolePermission.createMany({data:[{roleId:reviewerRole.id,permissionCode:"news.publish"}],skipDuplicates:true});
    }
    mode=nextMode;res.json({ok:true});
  });
  app.use(requireTrustedOriginForCookieAuth);
  app.use("/api/v1/admin/news",(req,res,next)=>{
    if(mode==="off"&&req.method==="POST"&&/^\/\d+\/suggestions$/.test(req.path))return res.status(503).json({error:"Generation disabled"});
    if(/^\/\d+\/schedule(?:\/cancel)?$/.test(req.path)){
      if(mode==="schedule-read-error"&&req.method==="GET")return res.status(503).json({error:"Fixture schedule read unavailable"});
      if(mode==="schedule-write-error"&&req.method==="POST")return res.status(503).json({error:"Fixture schedule request unavailable"});
    }
    next();
  },createNewsSuggestionsRouter(service));
  app.use(createApp());
  const server=app.listen(8185,"127.0.0.1",()=>console.log("Synthetic AI review API ready"));
  process.on("SIGTERM",()=>server.close(()=>{void prisma.$disconnect().then(()=>process.exit(0));}));
}
void main().catch(error=>{console.error(error);process.exit(1);});
