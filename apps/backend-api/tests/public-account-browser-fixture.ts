import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { mock } from "node:test";
import nodemailer from "nodemailer";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { createApp } from "../src/app";
import { signSession } from "../src/modules/v1/auth/session";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
async function main() {
  assert.equal(process.env.NODE_ENV,"test"); assert.equal(process.env.RBAC_TEST_DATABASE,"1");
  const db=new URL(process.env.DATABASE_URL!);
  assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/public70_[a-z0-9_]+$/);
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,"http://127.0.0.1:4185","http://127.0.0.1:5173");
  env.PUBLIC_SITE_URL="http://127.0.0.1:5173";
  env.SMTP_HOST="smtp.example.invalid";env.SMTP_USERNAME="fixture";env.SMTP_PASSWORD="fixture";
  env.GOOGLE_CLIENT_ID="fixture-client.apps.googleusercontent.test";
  const sent=new Map<string,string>();
  mock.method(nodemailer,"createTransport",()=>({sendMail:async(message:{to:string;text:string})=>{const url=message.text.match(/https?:\/\/\S+/)?.[0];if(url)sent.set(message.to,new URL(url.replace(/\.$/,"")).searchParams.get("token")!);}}));
  const googleEmail="public70-google@example.invalid";
  mock.method(OAuth2Client.prototype,"verifyIdToken",async()=>({getPayload:()=>({sub:"public70-google",email:googleEmail,email_verified:true,name:"Google Browser Applicant"})}));
  const admin=await prisma.role.findUniqueOrThrow({where:{name:"admin"}});
  const editor=await fixtureRole("public70_editor_"+randomUUID().slice(0,8),["dashboard.view","news.view"]);
  const {user:a}=await fixtureUser([admin]);
  const {user:e}=await fixtureUser([editor]);
  const {user:staff}=await fixtureUser([editor]);
  await prisma.user.update({where:{id:staff.id},data:{passwordHash:await bcrypt.hash("SyntheticStaff123",4),emailVerifiedAt:new Date()}});
  const app=createApp();
  const server=createServer((req,res)=>{
    const url=new URL(req.url??"/","http://127.0.0.1:8185");
    if(url.pathname==="/__public70"&&req.method==="GET"){
      const email=url.searchParams.get("email");
      res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"});
      res.end(JSON.stringify(email?{token:sent.get(email)??null}:{admin:signSession(a,true),editor:signSession(e,true),staffEmail:staff.email,googleEmail}));return;
    }
    if(url.pathname.startsWith("/api/v1/auth/")) res.on("finish",()=>console.log(req.method,url.pathname,res.statusCode));
    app(req,res);
  });
  server.listen(8185,"127.0.0.1",()=>console.log("Synthetic public account API ready"));
  process.on("SIGTERM",()=>server.close(()=>{mock.restoreAll();void prisma.$disconnect().then(()=>process.exit(0));}));
}
void main().catch(e=>{console.error(e);process.exit(1)});
