import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const staging = "https://staging.nmdc-feed.id";
const config = {
  VERCEL:"1", NMDC_EDGE_ROUTING:"true", NEXT_PUBLIC_PUBLIC_URL:staging,
  NEXT_PUBLIC_DASHBOARD_URL:staging, NEXT_PUBLIC_API_URL:staging,
  API_UPSTREAM_URL:"https://staging-api-internal.nmdc-feed.id",
  NMDC_CF_ACCESS_CLIENT_ID:"synthetic-id", NMDC_CF_ACCESS_CLIENT_SECRET:"synthetic-secret",
  DASHBOARD_UPSTREAM_URL:"",
};
const run=(extra:Record<string,string|undefined>)=>spawnSync(process.execPath,["-e",
  "(async()=>{const c=require('./next.config.js'); console.log(JSON.stringify({rewrites:await c.rewrites(),headers:await c.headers(),env:c.env}));})().catch(e=>{console.error(e.message);process.exit(1);})"
],{encoding:"utf8",env:{...process.env,...config,...extra}});
test("staging disables raw rewrites and adds noindex, without exposing service credentials",()=>{
  const result=run({});
  assert.equal(result.status,0,result.stderr);
  const out=JSON.parse(result.stdout);
  assert.deepEqual(out.rewrites,{beforeFiles:[]});
  assert.ok(out.headers.some((h:any)=>h.source==="/:path*"&&h.headers.some((v:any)=>v.key==="X-Robots-Tag")));
  assert.doesNotMatch(result.stdout,/synthetic-id|synthetic-secret|CF_ACCESS/);
});
test("staging rejects invalid origins or incomplete service credentials",()=>{
  for(const extra of [
    {API_UPSTREAM_URL:"https://wrong.example.invalid"},
    {NEXT_PUBLIC_API_URL:"https://staging-api-internal.nmdc-feed.id"},
    {NMDC_CF_ACCESS_CLIENT_SECRET:""},
    {NEXT_PUBLIC_PUBLIC_URL:"https://production.example.invalid"},
  ]) {
    const result=run(extra);assert.notEqual(result.status,0);assert.doesNotMatch(result.stderr,/synthetic-secret/);
  }
});
test("ordinary deployment keeps prior dashboard and API rewrites",()=>{
  const result=run({NMDC_EDGE_ROUTING:"false",NEXT_PUBLIC_PUBLIC_URL:"https://example.invalid",NEXT_PUBLIC_DASHBOARD_URL:"https://example.invalid",NEXT_PUBLIC_API_URL:"https://example.invalid",DASHBOARD_UPSTREAM_URL:"https://cms.example.invalid",API_UPSTREAM_URL:"https://api.example.invalid",NMDC_CF_ACCESS_CLIENT_ID:"",NMDC_CF_ACCESS_CLIENT_SECRET:""});
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).rewrites.beforeFiles.map((v:any)=>v.destination),[
    "https://cms.example.invalid/dashboard","https://cms.example.invalid/dashboard/:path*","https://api.example.invalid/api/v1/:path*",
  ]);
});

test("direct Vercel staging requires dedicated credentials without exposing them",()=>{
  const proxy = {
    NMDC_VERCEL_BROWSER_PROXY:"true",
    NMDC_BROWSER_CF_ACCESS_CLIENT_ID:"test-browser-service-id",
    NMDC_BROWSER_CF_ACCESS_CLIENT_SECRET:"test-browser-service-secret",
    NMDC_CMS_VERCEL_BYPASS_SECRET:"test-cms-secret",
  };
  const result=run(proxy);
  assert.equal(result.status,0,result.stderr);
  assert.doesNotMatch(result.stdout,/test-browser-service|test-cms-secret/);
  for(const key of ["NMDC_BROWSER_CF_ACCESS_CLIENT_ID","NMDC_BROWSER_CF_ACCESS_CLIENT_SECRET","NMDC_CMS_VERCEL_BYPASS_SECRET","NMDC_EDGE_ROUTING"]) {
    const bad=run({...proxy,[key]:""});
    assert.notEqual(bad.status,0,key);
    assert.doesNotMatch(bad.stderr,/test-browser-service|test-cms-secret/);
  }
});
