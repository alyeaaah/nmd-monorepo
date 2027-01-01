import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

type Condition = { type: string; value: { eq: string } };
type Transform = {
  type: string;
  op: string;
  target: { key: string | { pre: string } };
  args?: string;
  env?: string[];
};
type Route = {
  src: string;
  methods?: string[];
  has: Condition[];
  dest?: string;
  status?: number;
  headers: Record<string, string>;
  transforms?: Transform[];
};
const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as { routes: Route[] };
const stage = "staging.nmdc-feed.id";
function route(path: string, method = "GET", host = stage) {
  return config.routes.find(r => r.has.every(h => h.type === "host" && h.value.eq === host)
    && (!r.methods || r.methods.includes(method)) && new RegExp(r.src, "i").test(path));
}
function target(r: Route, path: string) {
  return path.replace(new RegExp(r.src, "i"), r.dest ?? "");
}
function hasTransform(r: Route, type: string, op: string, key: string) {
  return r.transforms?.find(t => t.type === type && t.op === op && t.target.key === key);
}

test("native browser proxy pins the staging host and full allowed API paths", () => {
  for (const [path, method] of [
    ["/api/v1/auth/login","POST"], ["/api/v1/auth/me","GET"],
    ["/api/v1/admin/news/123","PATCH"], ["/api/v1/admin/media","POST"],
    ["/api/v1/public/contact","POST"], ["/api/v1/permissions","GET"],
    ["/api/v1/users/1","DELETE"], ["/api/v1/public/news","GET"],
  ]) {
    const r = route(path, method)!;
    assert.equal(target(r, path), "https://staging-api-browser.nmdc-feed.id"+path);
    assert.equal(r.headers["Cache-Control"],"private, no-store");
    assert.equal(r.headers["x-vercel-enable-rewrite-caching"],"0");
    for (const name of ["Cookie","cookie","Authorization","authorization","Origin","origin","Content-Type","content-type"]) {
      assert.equal(hasTransform(r,"request.headers","delete",name),undefined);
    }
    assert.equal(hasTransform(r,"response.headers","delete","set-cookie"),undefined);
    assert.equal(route(path, method, "nmdc-staging-public.vercel.app"),undefined);
    assert.equal(route(path, method, "nmdc-feed.id"),undefined);
  }
});

test("unapproved paths and methods deny; revalidation remains local", () => {
  for (const path of [
    "/api/v1/internal/contact-delivery","/api/v1/open/products",
    "/api/v1/auth/../internal","/api/v1/public/%2e%2e/internal",
    "/api/v1/public/%2Fadmin","/api/v1/public//evil","/api/v1/unknown",
  ]) assert.equal(route(path)?.status,404,path);
  assert.equal(route("/api/v1/admin/media", "TRACE")?.status,404);
  assert.equal(route("/api/revalidate","POST"),undefined);
  assert.equal(route("/_next/static/file.js"),undefined);
  assert.equal(route("/news/my-story"),undefined);
});

test("service credentials are environment references; bypass-cookie requests are stripped", () => {
  const api=route("/api/v1/public/news")!;
  for (const [key,env] of [
    ["CF-Access-Client-Id","NMDC_BROWSER_CF_ACCESS_CLIENT_ID"],
    ["CF-Access-Client-Secret","NMDC_BROWSER_CF_ACCESS_CLIENT_SECRET"],
  ]) {
    const t=hasTransform(api,"request.headers","set",key);
    assert.equal(t?.args,"$"+env); assert.deepEqual(t?.env,[env]);
  }
  for (const r of config.routes.filter(r=>r.dest)) {
    for (const key of ["x-vercel-set-bypass-cookie","x-vercel-protection-bypass"]) {
      assert.ok(hasTransform(r,"request.headers","delete",key));
      assert.ok(hasTransform(r,"request.query","delete",key));
      assert.ok(hasTransform(r,"response.headers","delete",key));
    }
  }
});

test("CMS rewrite preserves prefixes and SPA assets, strips browser credentials", () => {
  for (const path of ["/dashboard","/dashboard/","/dashboard/editor/123","/dashboard/assets/main.js","/dashboard/site.webmanifest"]) {
    const r=route(path)!;
    assert.equal(target(r,path),"https://nmdc-staging-cms.vercel.app"+path);
    assert.equal(hasTransform(r,"request.headers","set","x-vercel-protection-bypass")?.args,"$NMDC_CMS_VERCEL_BYPASS_SECRET");
    assert.ok(hasTransform(r,"request.headers","delete","cookie"));
    assert.ok(hasTransform(r,"request.headers","delete","authorization"));
    assert.ok(hasTransform(r,"response.headers","delete","set-cookie"));
    assert.equal(route(path,"POST")?.status,405);
  }
  assert.equal(route("/dashboard-other"),undefined);
  const manifest=JSON.parse(readFileSync(new URL("../../internal-dashboard/public/site.webmanifest", import.meta.url),"utf8")) as {icons:{src:string}[];scope:string;start_url:string};
  assert.equal(manifest.scope,"/dashboard/");
  assert.equal(manifest.start_url,"/dashboard/");
  for (const icon of manifest.icons) assert.ok(icon.src.startsWith("/dashboard/"));
});
