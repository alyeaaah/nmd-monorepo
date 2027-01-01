// Compare two reviewed checkouts against the same synthetic disposable rows.
// Run with node --import tsx, RBAC_TEST_DATABASE=1, and NMDC_BASELINE_BACKEND
// pointing at the baseline checkout's apps/backend-api directory.
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { mock } from "node:test";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import { authService } from "../src/modules/v1/auth/auth.service";
import { env } from "../src/config/env";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { prisma } from "../src/config/prisma";
import { resolveAuthContextForUserId } from "../src/middlewares/require-auth";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { isRetiredNmdPermission } from "@repo/shared-schema";

async function main() {
const db = new URL(process.env.DATABASE_URL ?? "");
assert.equal(process.env.RBAC_TEST_DATABASE,"1");
assert.ok(["localhost","127.0.0.1"].includes(db.hostname) && /^\/retire69_[a-z0-9_]+$/.test(db.pathname),"disposable retirement test database only");
assert.ok(process.env.NMDC_BASELINE_BACKEND,"reviewed baseline backend directory required");
const oldRoot=resolve(process.env.NMDC_BASELINE_BACKEND);
const oldAuth=await import(pathToFileURL(resolve(oldRoot,"src/middlewares/require-auth.ts")).href);
const oldDb=await import(pathToFileURL(resolve(oldRoot,"src/config/prisma.ts")).href);
try {
  const suffix=randomUUID().slice(0,8);
  const legacy=await prisma.role.findUniqueOrThrow({where:{name:"nmd_access"}});
  const staff=await fixtureRole("retire_staff_"+suffix,["dashboard.view","news.view"]);
  const both=await fixtureRole("retire_mixed_"+suffix,["dashboard.view","news.view","nmd_requests.view","nmd_requests.update"]);
  const active=await fixtureUser([staff]);
  await prisma.user.update({where:{id:active.user.id},data:{emailVerifiedAt:new Date(),passwordHash:await bcrypt.hash("SyntheticPassword123",4)}});
  const mixed=await fixtureUser([both,legacy],"active",{nmdVerified:true});
  const disabled=await fixtureUser([staff,legacy],"inactive",{nmdVerified:true});
  const waiting=await fixtureUser([staff,legacy],"waiting");
  const inviteToken=randomUUID()+randomUUID();
  // The waiting fixture retains its synthetic invitation lifecycle metadata.
  await prisma.userProfile.update({where:{userId:waiting.user.id},data:{
    invitationTokenHash:createHash("sha256").update(inviteToken).digest("hex"),invitationExpiresAt:new Date(Date.now()+86400000)
  }});
  const noGrant=await fixtureUser([]);
  const professional=await prisma.user.create({data:{
    email:`${randomUUID()}@example.invalid`,name:"Archived professional fixture",authProvider:"credentials",
    emailVerifiedAt:new Date(),roles:{create:{roleId:legacy.id}},
    profile:{create:{hasStaffProfile:false,hasHcpProfile:true,verificationStatus:"verified",professionalTitle:"Test only",licenseNumber:"FIXTURE",verifiedAt:new Date()}}
  }});
  const cases=[
    ["staff-only",active.user.id,true],["mixed",mixed.user.id,true],["disabled",disabled.user.id,false],
    ["waiting",waiting.user.id,false],["no-grant",noGrant.user.id,true],["professional-only",professional.id,false],
  ] as const;
  async function snapshot() {
    return prisma.user.findMany({where:{id:{in:cases.map(row=>row[1])}},orderBy:{id:"asc"},include:{profile:true,roles:{orderBy:{roleId:"asc"},include:{role:{include:{rolePermissions:{orderBy:{permissionCode:"asc"}}}}}}}});
  }
  const before=await snapshot();
  let observedLegacy=false;
  for(const [label,id,staffEligible] of cases) {
    const old=await oldAuth.resolveAuthContextForUserId(id);
    const next=await resolveAuthContextForUserId(id);
    assert.ok(old&&next, label);
    assert.equal(next.staffEligible,staffEligible,label);
    assert.deepEqual(next.roleNames,staffEligible?old.roleNames.filter((r:string)=>r!=="nmd_access"):[]);
    assert.deepEqual(next.permissions,staffEligible?old.permissions.filter((p:string)=>!isRetiredNmdPermission(p)):[]);
    assert.equal(next.nmdVerificationStatus,null);
    observedLegacy ||= old.permissions.some((p:string)=>isRetiredNmdPermission(p));
    console.log("PASS",label,"before",old.permissions.join(",")||"none","after",next.permissions.join(",")||"none");
  }
  assert.ok(observedLegacy,"baseline must actually expose some retired permission for comparison");
  assert.deepEqual(await snapshot(),before,"all six exact synthetic identities, role links/grants and profile/invitation/verification rows preserved");
  console.log("PASS unchanged historical and staff records");
  const expected=["dashboard.view","news.view"];
  const loggedIn=await authService.login({email:active.user.email,password:"SyntheticPassword123"});
  assert.deepEqual(loggedIn.user.permissions,expected);
  assert.deepEqual(loggedIn.user.roles,[staff.name]);
  env.GOOGLE_CLIENT_ID ??= "local-only-google-client";
  const mockId=randomUUID();
  mock.method(OAuth2Client.prototype,"verifyIdToken",async()=>({getPayload:()=>({sub:mockId,email:active.user.email,email_verified:true})}));
  const google=await authService.googleAuth({idToken:"synthetic-token"});
  assert.deepEqual(google.user.permissions,expected);
  assert.deepEqual(google.user.roles,[staff.name]);
  assert.equal(await prisma.userRole.count({where:{userId:active.user.id}}),1);
  console.log("PASS existing active staff password and mocked Google sign-in preserve exact grants");
  const accepted=await authService.acceptStaffInvitation({token:inviteToken,password:"SyntheticPassword123"});
  assert.deepEqual(accepted.user.permissions,expected);
  assert.deepEqual(accepted.user.roles,[staff.name]);
  assert.equal(await prisma.userRole.count({where:{userId:waiting.user.id,roleId:legacy.id}}),1);
  assert.ok((await prisma.userProfile.findUniqueOrThrow({where:{userId:waiting.user.id}})).invitationConsumedAt);
  console.log("PASS invited mixed staff accepts password invitation without deleting historical NMD association");

} finally { mock.restoreAll(); await prisma.$disconnect(); await oldDb.prisma.$disconnect(); }

}
main().catch(error=>{console.error(error);process.exitCode=1;});
