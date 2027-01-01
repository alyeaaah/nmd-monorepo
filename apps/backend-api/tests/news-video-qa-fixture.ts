// Local-only synthetic video UI fixture. Never use a hosted database.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import express from "express";
import cors from "cors";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

async function main() {
  const db=new URL(process.env.DATABASE_URL??"");
  assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.RBAC_TEST_DATABASE,"1");
  assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/issue95_[a-z0-9_]+$/);
  const origin="http://127.0.0.1:4185";env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin,"http://127.0.0.1:5173");
  // This synthetic runtime must never send cache credentials to other hosts.
  assert.equal(env.PUBLIC_SITE_URL,"http://127.0.0.1:5173");assert.equal(env.REVALIDATE_UPSTREAM_URL,undefined);
  assert.equal(env.REVALIDATE_SECRET,"synthetic-video-qa-revalidation-only-95");
  const initialSecret=env.REVALIDATE_SECRET;
  const suffix=randomUUID().slice(0,8);
  const perms=["dashboard.view","news.view","news.create","news.update","news_categories.view","media_assets.view"];
  const writer=await fixtureRole("video-qa-writer-"+suffix,perms);
  const publisher=await fixtureRole("video-qa-publisher-"+suffix,[...perms,"news.publish"]);
  const users=await Promise.all([fixtureUser([writer]),fixtureUser([publisher])]);
  const password="fixture-only-strong-password1";const passwordHash=await bcrypt.hash(password,4);
  await Promise.all(users.map(({user})=>prisma.user.update({where:{id:user.id},data:{passwordHash,emailVerifiedAt:new Date()}})));
  const category=await prisma.newsCategory.create({data:{name:"Video QA "+suffix,slug:"video-qa-"+suffix}});
  const assets=await Promise.all(["alpha","bravo"].map(name=>prisma.mediaAsset.create({data:{provider:"fixture",publicId:"video-"+name+"-"+suffix,
    resourceType:"image",url:"https://assets.fixture.invalid/"+name+"-"+suffix+".png",format:"png",byteSize:64,verified:true,verifiedBy:users[0].user.id}})));
  const app=express();app.use(cors({origin,credentials:true}));app.use(express.json({limit:"1mb"}));
  app.get("/__issue95",(_req,res)=>res.json({credentials:users.map(({user})=>({email:user.email,password})),categoryId:String(category.id),assets,suffix}));
  app.post("/__issue95/cache-mode",(req,res)=>{
    if(req.body.mode==="off")env.REVALIDATE_SECRET=undefined;
    else if(req.body.mode==="on")env.REVALIDATE_SECRET=initialSecret;
    else return res.status(400).json({error:"unsupported fixture"});
    return res.json({mode:req.body.mode});
  });
  app.use(createApp());
  const server=app.listen(8185,"127.0.0.1",()=>console.log("Synthetic video UI API ready"));
  process.on("SIGTERM",()=>server.close(()=>{void prisma.$disconnect().then(()=>process.exit(0));}));
}
void main().catch(error=>{console.error(error);process.exit(1);});
