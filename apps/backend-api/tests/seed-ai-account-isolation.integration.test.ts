import assert from "node:assert/strict";
import { test } from "node:test";
import { prisma } from "../src/config/prisma";

test("seeded generation remains superadmin-only after public-account retirement changes",{
  skip:process.env.RBAC_TEST_DATABASE!=="1",
},async t=>{
  assert.equal(new URL(process.env.DATABASE_URL??"").hostname,"127.0.0.1");
  t.after(async()=>{await prisma.$disconnect()});
  const roles=await prisma.role.findMany({where:{name:{in:["admin","superadmin","nmd_access"]}},include:{rolePermissions:true}});
  const grants=(name:string)=>{const role=roles.find(r=>r.name===name);assert.ok(role);return role.rolePermissions.map(p=>p.permissionCode);};
  const admin=grants("admin"),superadmin=grants("superadmin"),retired=grants("nmd_access");
  assert.ok(!admin.includes("news.generate")&&!admin.includes("news.publish"));
  assert.ok(superadmin.includes("news.generate"));
  assert.ok(!retired.includes("news.generate")&&!retired.includes("news.publish"));
  const all=await prisma.rolePermission.findMany({where:{permissionCode:"news.generate"},include:{role:true}});
  // Dynamic test roles can be added by other suites, but none of the
  // automatically seeded system roles other than superadmin receive it.
  assert.deepEqual(all.filter(g=>g.role.isSystem).map(g=>g.role.name),["superadmin"]);
  console.log("PASS only the seeded superadmin receives generation; ordinary admin and retired NMD cannot generate or publish");
});
