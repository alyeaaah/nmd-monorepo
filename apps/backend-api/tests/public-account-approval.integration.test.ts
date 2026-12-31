import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { mock, test } from "node:test";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import { OAuth2Client } from "google-auth-library";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { signSession, SESSION_COOKIE } from "../src/modules/v1/auth/session";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

test("public account review is independent of staff authorization and current for existing sessions", {
  skip: process.env.RBAC_TEST_DATABASE !== "1" && "Requires disposable localhost PostgreSQL",
}, async t => {
  assert.ok(["localhost","127.0.0.1"].includes(new URL(process.env.DATABASE_URL!).hostname));
  const [privileges]=await prisma.$queryRaw<{canRead:boolean;canInsert:boolean;canUpdate:boolean;canDelete:boolean;canTruncate:boolean;rls:boolean}[]>`
    SELECT has_table_privilege(current_user,'public.public_account_decisions','SELECT') AS "canRead",
      has_table_privilege(current_user,'public.public_account_decisions','INSERT') AS "canInsert",
      has_table_privilege(current_user,'public.public_account_decisions','UPDATE') AS "canUpdate",
      has_table_privilege(current_user,'public.public_account_decisions','DELETE') AS "canDelete",
      has_table_privilege(current_user,'public.public_account_decisions','TRUNCATE') AS "canTruncate",
      (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.public_account_decisions'::regclass) AS "rls"
  `;
  assert.deepEqual(privileges,{canRead:true,canInsert:true,canUpdate:false,canDelete:false,canTruncate:false,rls:true});
  const origin="http://localhost:5173";
  const emailAddress=()=>`${randomUUID()}@example.invalid`;
  const password="PublicSynthetic123";
  env.CORS_ORIGINS.splice(0,env.CORS_ORIGINS.length,origin);
  env.GOOGLE_CLIENT_ID ??= "test-google-client";
  env.SMTP_HOST="smtp.example.invalid"; env.SMTP_USERNAME="fixture"; env.SMTP_PASSWORD="fixture";
  const sent: {to:string;text:string}[]=[];
  mock.method(nodemailer,"createTransport",()=>({sendMail:async (message:{to:string;text:string})=>{sent.push(message);}}));
  let googlePayload={sub:randomUUID(),email:emailAddress(),email_verified:true,name:"Google applicant"};
  mock.method(OAuth2Client.prototype,"verifyIdToken",async()=>({getPayload:()=>googlePayload}));
  const server=createApp().listen(0,"127.0.0.1");
  await new Promise<void>(r=>server.once("listening",r));
  const base=`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  t.after(async()=>{server.close();mock.restoreAll();await prisma.$disconnect();});
  async function request(path:string, opts:{method?:string;body?:unknown;cookie?:string;token?:string;origin?:string}={}) {
    const response=await fetch(base+path,{method:opts.method??"GET",headers:{
      ...(opts.body?{"Content-Type":"application/json"}:{}),
      ...(opts.cookie?{Cookie:opts.cookie}:{}),
      ...(opts.token?{Authorization:"Bearer "+opts.token}:{}),
      Origin:opts.origin??origin,
    },body:opts.body?JSON.stringify(opts.body):undefined});
    return {status:response.status,body:await response.json().catch(()=>null) as any,
      cookie:response.headers.getSetCookie().find(c=>c.startsWith(SESSION_COOKIE+"="))?.split(";")[0],
      cache:response.headers.get("cache-control")};
  }
  const adminRole=await prisma.role.findUniqueOrThrow({where:{name:"admin"}});
  const {user:admin}=await fixtureUser([adminRole]);
  const adminToken=signSession(admin,true);
  const serviceToken=signSession(admin);
  const {user:secondAdmin}=await fixtureUser([adminRole]);
  const admin2=signSession(secondAdmin,true);
  const editorRole=await fixtureRole("review_editor_"+randomUUID().slice(0,8),["dashboard.view","news.view"]);
  const {user:editor}=await fixtureUser([editorRole]);
  const editorToken=signSession(editor,true);
  const {user:disabledAdmin}=await fixtureUser([adminRole],"inactive");
  const disabledToken=signSession(disabledAdmin,true);
  const email=emailAddress();
  const register=await request("/auth/register",{method:"POST",body:{name:"Password applicant",email,password}});
  assert.equal(register.status,201,JSON.stringify(register.body));
  const user=await prisma.user.findUniqueOrThrow({where:{email}});
  assert.equal(user.publicAccountStatus,"PENDING");
  assert.equal(user.emailVerifiedAt,null);
  assert.equal(await prisma.userRole.count({where:{userId:user.id}}),0);
  assert.equal(await prisma.userProfile.count({where:{userId:user.id}}),0);
  assert.equal((await request("/auth/login",{method:"POST",body:{email,password}})).status,403);
  const decide=(id:string,status:"APPROVED"|"REJECTED",token=adminToken)=>request(`/admin/public-accounts/${id}/decision`,{method:"POST",body:{status},token});
  assert.equal((await decide(user.id,"APPROVED")).status,409);
  assert.equal(await prisma.publicAccountDecision.count({where:{userId:user.id}}),0);
  const verificationURL=sent.find(m=>m.to===email)!.text.match(/https?:\/\/\S+/)![0];
  const verificationToken=new URL(verificationURL.replace(/\.$/,"")).searchParams.get("token");
  assert.equal(verificationToken?.length,64,"captured verification token");
  assert.equal(user.emailVerificationTokenHash,createHash("sha256").update(verificationToken!).digest("hex"));
  const verify=await request("/auth/verify-email",{method:"POST",body:{token:verificationToken}});
  assert.equal(verify.status,200,JSON.stringify(verify.body));
  const login=await request("/auth/login",{method:"POST",body:{email,password}});
  assert.equal(login.status,200);
  assert.equal(login.body.data.user.publicAccountStatus,"PENDING");
  assert.deepEqual(login.body.data.user.permissions,[]);
  assert.ok(login.cookie);
  const cookie=login.cookie!;
  assert.equal((await request("/auth/public-account",{cookie})).status,403);
  const pendingMe=await request("/auth/me",{cookie});
  assert.equal(pendingMe.status,200);
  assert.equal(pendingMe.body.data.publicAccountStatus,"PENDING");
  assert.equal(pendingMe.cache,"no-store");
  assert.equal((await request("/admin/news",{cookie})).status,403);
  assert.equal((await request("/admin/public-accounts")).status,401);
  for(const token of [serviceToken,editorToken,disabledToken]) {
    assert.equal((await request("/admin/public-accounts",{token})).status,403);
    assert.equal((await decide(user.id,"APPROVED",token)).status,403);
  }
  assert.equal((await request("/admin/public-accounts",{cookie})).status,403);
  assert.equal((await request(`/admin/public-accounts/${user.id}/decision`,{method:"POST",body:{status:"APPROVED"},cookie})).status,403);
  assert.equal((await decide(admin.id,"APPROVED")).status,403);
  assert.equal((await request(`/admin/public-accounts/${user.id}/decision`,{method:"POST",body:{status:"APPROVED",actorId:editor.id},token:adminToken})).status,400);
  const queue=await request("/admin/public-accounts?status=PENDING&page=1",{token:adminToken});
  assert.equal(queue.status,200);
  assert.ok(queue.body.data.data.some((a:any)=>a.id===user.id && a.decision===null));
  const before=await prisma.user.findUniqueOrThrow({where:{id:user.id},include:{profile:true,roles:true}});
  const results=await Promise.all([decide(user.id,"APPROVED"),decide(user.id,"APPROVED",admin2)]);
  assert.deepEqual(results.map(r=>r.status),[200,200],JSON.stringify(results.map(r=>r.body)));
  const approved=await prisma.publicAccountDecision.findUniqueOrThrow({where:{userId:user.id}});
  assert.ok([admin.id,secondAdmin.id].includes(approved.actorId));
  assert.equal(approved.status,"APPROVED");
  assert.deepEqual(results[0].body.data.decision,results[1].body.data.decision);
  assert.equal(await prisma.publicAccountDecision.count({where:{userId:user.id}}),1);
  assert.equal((await decide(user.id,"REJECTED")).status,409);
  assert.equal((await request("/auth/me",{cookie})).body.data.publicAccountStatus,"APPROVED");
  const account=await request("/auth/public-account",{cookie});
  assert.equal(account.status,200);
  assert.equal(account.cache,"no-store");
  assert.deepEqual(account.body.data,{id:user.id,name:user.name,email:user.email});
  assert.equal((await request("/admin/news",{cookie})).status,403);
  const after=await prisma.user.findUniqueOrThrow({where:{id:user.id},include:{profile:true,roles:true}});
  assert.deepEqual({...after,publicAccountStatus:before.publicAccountStatus,updatedAt:before.updatedAt},before);
  assert.equal((await request("/admin/public-accounts?status=APPROVED&page=1",{token:adminToken})).body.data.data.some((a:any)=>a.id===user.id && a.decision.actorId===approved.actorId),true);
  const google=await request("/auth/google-auth",{method:"POST",body:{idToken:"synthetic"}});
  assert.equal(google.status,200);
  assert.equal(google.body.data.user.publicAccountStatus,"PENDING");
  assert.deepEqual(google.body.data.user.permissions,[]);
  const googleId=google.body.data.user.id;
  const googleCookie=google.cookie!;
  assert.equal((await request("/auth/public-account",{cookie:googleCookie})).status,403);
  const rejected=await decide(googleId,"REJECTED");
  assert.equal(rejected.status,200);
  assert.equal((await request("/auth/me",{cookie:googleCookie})).body.data.publicAccountStatus,"REJECTED");
  assert.equal((await request("/auth/public-account",{cookie:googleCookie})).status,403);
  assert.equal((await request("/auth/google-auth",{method:"POST",body:{idToken:"synthetic"}})).body.data.user.publicAccountStatus,"REJECTED");
  assert.equal(await prisma.userRole.count({where:{userId:googleId}}),0);
  const unverifiedGoogle={...googlePayload,email_verified:false,sub:randomUUID(),email:emailAddress()};
  googlePayload=unverifiedGoogle;
  assert.equal((await request("/auth/google-auth",{method:"POST",body:{idToken:"synthetic"}})).status,401);
  assert.equal(await prisma.user.count({where:{email:unverifiedGoogle.email}}),0);
  // Staff invitation and recovery remain independent and do not create a public request.
  const {user:invited}=await fixtureUser([editorRole],"waiting");
  const inviteToken=randomUUID()+randomUUID();
  await prisma.userProfile.update({where:{userId:invited.id},data:{invitationTokenHash:createHash("sha256").update(inviteToken).digest("hex"),invitationExpiresAt:new Date(Date.now()+3600000)}});
  const accepted=await request("/auth/staff-invitations/accept",{method:"POST",body:{token:inviteToken,password}});
  assert.equal(accepted.status,200,JSON.stringify(accepted.body));
  assert.equal(accepted.body.data.user.publicAccountStatus,null);
  assert.ok(accepted.body.data.user.permissions.includes("news.view"));
  assert.equal((await request("/admin/news",{cookie:accepted.cookie})).status,200);
  const staffLogin=await request("/auth/login",{method:"POST",body:{email:invited.email,password}});
  assert.equal(staffLogin.status,200);
  googlePayload={sub:randomUUID(),email:invited.email,email_verified:true,name:"Invited staff"};
  const staffGoogle=await request("/auth/google-auth",{method:"POST",body:{idToken:"synthetic"}});
  assert.equal(staffGoogle.status,200);
  assert.deepEqual(staffGoogle.body.data.user.permissions,accepted.body.data.user.permissions);
  assert.equal(staffGoogle.body.data.user.publicAccountStatus,null);
  assert.equal((await request("/auth/forgot-password",{method:"POST",body:{email:invited.email}})).status,200);
  const resetUrl=sent.find(m=>m.to===invited.email)!.text.match(/https?:\/\/\S+/)![0];
  const resetToken=new URL(resetUrl.replace(/\.$/,"")).searchParams.get("token");
  assert.equal((await request("/auth/reset-password",{method:"POST",body:{token:resetToken,password:"UpdatedSynthetic123"}})).status,200);
  assert.equal((await request("/auth/login",{method:"POST",body:{email:invited.email,password:"UpdatedSynthetic123"}})).status,200);
  assert.equal(await prisma.userRole.count({where:{userId:invited.id}}),1);
  assert.equal(await prisma.publicAccountDecision.count({where:{userId:invited.id}}),0);
  assert.equal((await request("/public/news")).status,200);
});
