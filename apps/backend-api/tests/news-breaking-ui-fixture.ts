// Synthetic loopback-only browser fixture. Never point at a hosted database.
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
  const db = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(process.env.NODE_ENV,"test");
  assert.equal(process.env.RBAC_TEST_DATABASE,"1");
  assert.equal(db.hostname,"127.0.0.1");
  assert.match(db.pathname,/^\/issue78_[a-z0-9_]+$/);
  const origins = ["http://127.0.0.1:4185","http://127.0.0.1:5173"];
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,...origins);
  const suffix = randomUUID().slice(0,8);
  const perms = ["dashboard.view","news.view","news.create","news.update","news_categories.view"];
  const writer = await fixtureRole("breaking-ui-writer-"+suffix,perms);
  const publisher = await fixtureRole("breaking-ui-publisher-"+suffix,[...perms,"news.publish"]);
  const users = await Promise.all([fixtureUser([writer]),fixtureUser([publisher])]);
  const password="fixture-only-strong-password1";
  const passwordHash=await bcrypt.hash(password,4);
  await Promise.all(users.map(({user})=>prisma.user.update({where:{id:user.id},data:{passwordHash,emailVerifiedAt:new Date()}})));
  const category=await prisma.newsCategory.create({data:{name:"Breaking UI "+suffix,slug:"breaking-ui-"+suffix}});
  const app=express();
  app.use(cors({origin:origins,credentials:true}));
  app.use(express.json({limit:"1mb"}));
  app.get("/__issue81",(_req,res)=>res.json({credentials:users.map(({user})=>({email:user.email,password})),categoryId:String(category.id),suffix}));
  app.post("/__issue81/revoke",async(_req,res)=>{
    await prisma.rolePermission.deleteMany({where:{roleId:publisher.id,permissionCode:"news.publish"}});
    res.json({ok:true});
  });
  app.use(createApp());
  const server=app.listen(8185,"127.0.0.1",()=>console.log("Synthetic breaking UI API ready"));
  process.on("SIGTERM",()=>server.close(()=>{void prisma.$disconnect().then(()=>process.exit(0));}));
}
void main().catch(error=>{console.error(error);process.exit(1);});
