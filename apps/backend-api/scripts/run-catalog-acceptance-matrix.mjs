/**
 * #67: build and test the exact checkout; run the integrated catalog matrix
 * twice against two independently created local disposable PostgreSQL DBs.
 * See docs/catalog-acceptance-matrix.md. Never supply a live connection.
 */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { openSync, closeSync, mkdirSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"../../..");
const out=resolve(process.env.CATALOG_MATRIX_OUTPUT??join(root,".catalog-matrix-evidence"));
mkdirSync(out,{recursive:true});
const matrixOnly=process.argv.includes("--matrix-only");
const adminDiagnostic=process.env.LAUNCH_ROLE_ADMIN_DIAGNOSTIC==="1";
if(adminDiagnostic){
  assert.ok(matrixOnly,"focused diagnostic requires prebuilt local apps");
  assert.equal(process.env.LAUNCH_ROLE_MATRIX,"1");
}
const ownerBase=new URL(process.env.CATALOG_MATRIX_OWNER_URL??"");
const appBase=new URL(process.env.CATALOG_MATRIX_APP_URL??"");
for(const url of [ownerBase,appBase]){
  assert.ok(["postgresql:","postgres:"].includes(url.protocol));
  assert.equal(url.hostname,"127.0.0.1","Explicit local PostgreSQL only");
  assert.equal(url.pathname,"/postgres","Use the local postgres maintenance database, not an application DB");
  assert.equal(url.search,"","No connection routing or query parameters allowed");
}
assert.equal(ownerBase.port,appBase.port);assert.notEqual(ownerBase.username,"app_role");assert.equal(appBase.username,"app_role");
const prefix="catalog67_"+randomBytes(5).toString("hex");
const pgOwner=new pg.Client({connectionString:ownerBase.toString()});
const created=new Set(),children=new Set();
const baseEnv={...process.env,
  NODE_ENV:"test",RBAC_TEST_DATABASE:"1",JWT_SECRET:"synthetic-catalog67-local-test-secret-not-production",
  CLOUDINARY_URL:"cloudinary://synthetic:synthetic@synthetic",
  NEXT_PUBLIC_API_URL:"http://127.0.0.1:8185",API_UPSTREAM_URL:"http://127.0.0.1:8185",
  NEXT_PUBLIC_PUBLIC_URL:"http://127.0.0.1:5173",NEXT_PUBLIC_DASHBOARD_URL:"http://127.0.0.1:4185",
  DASHBOARD_UPSTREAM_URL:"http://127.0.0.1:4185",NEXT_PUBLIC_GOOGLE_CLIENT_ID:"fixture.apps.googleusercontent.test",
  NEXT_PUBLIC_CAPTCHA_ENABLED:"false",NEXT_PUBLIC_CAPTCHA_SITE_KEY:"fixture-only-key",
  VITE_API_URL:"http://127.0.0.1:8185",VITE_PUBLIC_URL:"http://127.0.0.1:5173",VITE_DASHBOARD_URL:"http://127.0.0.1:4185",
  REVALIDATE_SECRET:"synthetic-catalog67-revalidation-secret",PUBLIC_SITE_URL:"http://127.0.0.1:5173",
};
for(const k of Object.keys(baseEnv)) if(/^(SMTP_|EMAIL_|RESEND_|DATABASE_URL$|DIRECT_URL$|SESSION_COOKIE_DOMAIN$)/.test(k)) delete baseEnv[k];
function databaseEnv(name){
  assert.match(name,/^catalog67_[a-f0-9]{10}_(suite|1|2)$/);
  const owner=new URL(ownerBase),app=new URL(appBase);owner.pathname="/"+name;app.pathname="/"+name;
  return {...baseEnv,DIRECT_URL:owner.toString(),DATABASE_URL:app.toString()};
}
function launch(command,args,env,log){
  const fd=openSync(log,"w");
  const child=spawn(command,args,{cwd:root,env,stdio:["ignore",fd,fd],detached:true});
  closeSync(fd);
  children.add(child);
  const done=new Promise(resolve=>{
    child.once("error",()=>{children.delete(child);resolve({code:1,signal:null});});
    child.once("exit",(code,signal)=>{children.delete(child);resolve({code,signal});});
  });
  return {child,done};
}
async function run(command,args,env,log){
  const {done}=launch(command,args,env,log);
  const exit=await done;
  if(exit.code!==0) throw Error("Command failed: "+command+" "+args.join(" ")+" (see "+log+")");
}
async function stop(proc){
  if(!proc)return;
  if(children.has(proc.child)){try{process.kill(-proc.child.pid,"SIGTERM")}catch{}}
  await Promise.race([proc.done,sleep(5000)]);
  if(children.has(proc.child)){try{process.kill(-proc.child.pid,"SIGKILL")}catch{}await proc.done;}
}
async function waitPort(url,proc){
  for(let i=0;i<150;i++){if(!children.has(proc.child))throw Error("Local fixture/server stopped before ready: "+url);
    try{const res=await fetch(url,{signal:AbortSignal.timeout(1000)});if(res.ok)return;}catch{}
    await sleep(200);
  }throw Error("Local server not ready: "+url);
}
async function freePort(port){
  const server=createServer();
  await new Promise((yes,no)=>{server.once("error",no);server.listen(port,"127.0.0.1",yes);});
  await new Promise(resolve=>server.close(resolve));
}
async function prepare(name,folder) {
  const env=databaseEnv(name);
  mkdirSync(folder,{recursive:true});
  await pgOwner.query(`CREATE DATABASE "${name}"`);created.add(name);
  await run("pnpm",["--filter","backend-api","prisma:migrate:deploy"],env,join(folder,"migration.log"));
  await run("pnpm",["--filter","backend-api","prisma:seed"],env,join(folder,"seed.log"));
  await run("pnpm",["--filter","backend-api","prisma:preflight"],env,join(folder,"preflight.log"));
  await run("pnpm",["--filter","backend-api","prisma:migrate:deploy"],env,join(folder,"migration-noop.log"));
  const c=new pg.Client({connectionString:env.DIRECT_URL});await c.connect();
  try{
    // Existing baseline tables need local compatibility grants. Modern
    // migration-owned RLS/limited grants remain untouched.
    await c.query(`GRANT USAGE ON SCHEMA public TO app_role;
      GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.users,public.roles,public.permissions,public.user_profiles,public.user_roles,public.role_permissions,public.news,public.news_categories,public.product_categories,public.products,public.product_images,public.product_warnings,public.dosage_forms,public."contact-submissions" TO app_role;
      GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO app_role;
      GRANT SELECT,UPDATE ON public.authz_state TO app_role;`);
  }finally{await c.end();}
  console.log("Prepared isolated "+name+" (fresh migration, seed, preflight, no-op)");
  return env;
}
async function remove(name){
  assert.match(name,/^catalog67_[a-f0-9]{10}_(suite|1|2)$/);
  if(created.has(name)){await pgOwner.query(`DROP DATABASE "${name}" WITH (FORCE)`);created.delete(name);console.log("Dropped isolated "+name);}
}
async function matrix(runNumber){
  const name=prefix+"_"+runNumber,folder=join(out,"run-"+runNumber);
  const env=await prepare(name,folder);
  let fixture,dash,site;
  try{
    fixture=launch("pnpm",["--filter","backend-api","exec","node","--import","tsx","tests/catalog-matrix-browser-fixture.ts"],env,join(folder,"fixture.log"));
    await waitPort("http://127.0.0.1:8185/__catalog67",fixture);
    dash=launch("pnpm",["--filter","internal-dashboard","preview","--host","127.0.0.1","--port","4185"],env,join(folder,"dashboard-server.log"));
    site=launch("pnpm",["--filter","public-site","start"],{...env,NODE_ENV:"production"},join(folder,"public-server.log"));
    await Promise.all([waitPort("http://127.0.0.1:4185/dashboard/",dash),waitPort("http://127.0.0.1:5173/",site)]);
    await run("node",["apps/internal-dashboard/scripts/catalog-acceptance-matrix.mjs"],{...env,RUNNER_TEMP:join(folder,"browser")},join(folder,"matrix.log"));
    console.log("Integrated matrix run "+runNumber+" passed");
  }finally{await Promise.all([stop(site),stop(dash),stop(fixture)]);await remove(name);}
}
let shuttingDown=false;
async function cleanup(){
  if(shuttingDown)return;shuttingDown=true;
  for(const child of children)try{process.kill(-child.pid,"SIGKILL")}catch{}
  for(const name of [...created])try{await remove(name)}catch(error){console.error("Fixture cleanup failed for "+name);}
  await pgOwner.end();
}
for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>{void cleanup().finally(()=>process.exit(1));});
try{
  await pgOwner.connect();
  const roles=await pgOwner.query("SELECT rolname,rolsuper,rolbypassrls FROM pg_roles WHERE rolname IN ('app_role','anon','authenticated')");
  assert.equal(roles.rows.length,3,"Local fixture roles app_role, anon, authenticated must exist");
  const runtime=roles.rows.find(row=>row.rolname==="app_role");
  assert.deepEqual([runtime.rolsuper,runtime.rolbypassrls],[false,false]);
  for(const port of [8185,4185,5173,9288])await freePort(port);
  if(!matrixOnly){
    // Required verification on its own fresh disposable DB, separate from
    // exact-count browser fixtures. No production database is ever selected.
    const suite=prefix+"_suite",folder=join(out,"suite");
    await run("pnpm",["--filter","@repo/shared-schema","build"],baseEnv,join(out,"shared-build.log"));
    await run("pnpm",["--filter","backend-api","prisma:generate"],baseEnv,join(out,"prisma-generate.log"));
    const env=await prepare(suite,folder);
    try{
      await run("pnpm",["type-check","--force"],env,join(out,"typecheck.log"));
      await run("pnpm",["--filter","backend-api","test"],env,join(folder,"backend-tests.log"));
      await run("pnpm",["--filter","internal-dashboard","test"],env,join(out,"dashboard-tests.log"));
      await run("pnpm",["--filter","internal-dashboard","build"],{...baseEnv,NODE_ENV:"production"},join(out,"dashboard-build.log"));
      await run("pnpm",["--filter","public-site","build"],{...baseEnv,NODE_ENV:"production"},join(out,"public-build.log"));
    }finally{await remove(suite);}
  }else{
    assert.ok(existsSync(join(root,"apps/public-site/.next/BUILD_ID"))&&existsSync(join(root,"apps/internal-dashboard/dist/index.html")),"Existing local builds required for --matrix-only");
  }
  await matrix(1);
  if(adminDiagnostic) console.log("Focused admin-only diagnostic completed once; disposable database dropped.");
  else { await matrix(2); console.log("Catalog acceptance matrix completed twice; all disposable databases dropped."); }
}finally{await cleanup();}
