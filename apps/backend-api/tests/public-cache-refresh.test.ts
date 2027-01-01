import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { test } from "node:test";
import { env } from "../src/config/env";
import {
  checkPublicSiteRevalidation,
  revalidatePublicSite,
} from "../src/lib/public-site-revalidation";

test("cache check and explicit retry are bounded, scoped and do not expose secrets", async (t) => {
  const original = { url: env.PUBLIC_SITE_URL, secret: env.REVALIDATE_SECRET };
  const calls: unknown[] = [];
  let mode = "ok";
  const secret = "synthetic-cache-refresh-test-key-only";
  const server = createServer(async (req, res) => {
    assert.equal(req.url, "/api/revalidate");
    assert.equal(req.headers["x-revalidate-secret"], secret);
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const data = JSON.parse(Buffer.concat(chunks).toString());
    calls.push(data);
    if (mode === "timeout") return;
    if (mode === "reject") {
      res.statusCode = 401;
      return res.end("synthetic confidential response is never logged");
    }
    if (mode === "bad-ack") return res.end("arbitrary 200");
    if (mode === "redirect") {
      res.writeHead(302, { Location: "/forbidden" });
      return res.end();
    }
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ revalidated: { tags: data.tags, paths: [] } }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  env.PUBLIC_SITE_URL = "http://127.0.0.1:" + address.port;
  const logs: string[] = [];
  const warn = console.warn,
    error = console.error;
  console.warn = (message) => {
    logs.push(String(message));
  };
  console.error = (message) => {
    logs.push(String(message));
  };
  t.after(() => {
    console.warn = warn;
    console.error = error;
    env.PUBLIC_SITE_URL = original.url;
    env.REVALIDATE_SECRET = original.secret;
    server.closeAllConnections();
    server.close();
  });
  env.REVALIDATE_SECRET = undefined;
  assert.equal(await checkPublicSiteRevalidation(), "not_configured");
  env.REVALIDATE_SECRET = "too-short";
  assert.equal(await revalidatePublicSite(["news"]), "not_configured");
  assert.equal(calls.length, 0);
  env.REVALIDATE_SECRET = secret;
  assert.equal(await checkPublicSiteRevalidation(), "revalidated");
  assert.deepEqual(calls.at(-1), { tags: [] });
  mode = "reject";
  assert.equal(await revalidatePublicSite(["news"]), "failed");
  assert.deepEqual(calls.at(-1), { tags: ["news"] });
  mode = "bad-ack";
  assert.equal(await checkPublicSiteRevalidation(), "failed");
  mode = "redirect";
  assert.equal(await revalidatePublicSite(["news"]), "failed");
  assert.equal(calls.length, 4, "secret not forwarded to redirect destination");
  mode = "timeout";
  const start = Date.now();
  assert.equal(await revalidatePublicSite(["news"]), "failed");
  assert.ok(Date.now() - start >= 4500 && Date.now() - start < 6500);
  mode = "ok";
  assert.equal(await revalidatePublicSite(["news"]), "revalidated");
  assert.deepEqual(calls.at(-1), { tags: ["news"] });
  assert.ok(logs.some((line) => line.includes('"reason":"timeout"')));
  assert.ok(logs.some((line) => line.includes('"status":401')));
  assert.ok(!logs.join("\n").includes(secret));
  assert.ok(!logs.join("\n").includes("synthetic confidential response"));
});

test("configured revalidation credential must be at least 32 characters at process startup", () => {
  const short = "synthetic-short-cache-secret";
  const run = (REVALIDATE_SECRET: string) =>
    spawnSync(
      process.execPath,
      ["--import", "tsx", "-e", "require('./src/config/env.ts')"],
      {
        encoding: "utf8",
        env: { ...process.env, NODE_ENV: "test", REVALIDATE_SECRET },
      },
    );
  const invalid = run(short);
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /REVALIDATE_SECRET/);
  assert.ok(!invalid.stderr.includes(short));
  assert.equal(run("synthetic-valid-cache-secret-length").status, 0);
});

test("protected staging revalidation sends server-only credentials only to the pinned Vercel origin", async t => {
  const old = { PUBLIC_SITE_URL: env.PUBLIC_SITE_URL, REVALIDATE_SECRET: env.REVALIDATE_SECRET,
    REVALIDATE_UPSTREAM_URL: env.REVALIDATE_UPSTREAM_URL, REVALIDATE_VERCEL_BYPASS_SECRET: env.REVALIDATE_VERCEL_BYPASS_SECRET };
  const realFetch=globalThis.fetch;
  const key="synthetic-revalidation-key-for-staging-only", bypass="synthetic-protection-bypass-only-fixture";
  const calls: {url:string,init:RequestInit}[]=[];
  globalThis.fetch=async(input,init)=>{
    calls.push({url:String(input),init:init??{}});
    return new Response(JSON.stringify({revalidated:{tags:[],paths:[]}}),{status:200});
  };
  t.after(()=>{globalThis.fetch=realFetch;Object.assign(env,old)});
  env.PUBLIC_SITE_URL="https://staging.nmdc-feed.id";
  env.REVALIDATE_SECRET=key;
  env.REVALIDATE_UPSTREAM_URL="https://nmdc-staging-public.vercel.app";
  env.REVALIDATE_VERCEL_BYPASS_SECRET=bypass;
  assert.equal(await checkPublicSiteRevalidation(),"revalidated");
  assert.equal(calls[0].url,"https://nmdc-staging-public.vercel.app/api/revalidate");
  assert.equal(calls[0].init.redirect,"error");
  assert.deepEqual(calls[0].init.headers,{"Content-Type":"application/json","x-revalidate-secret":key,"x-vercel-protection-bypass":bypass});
  env.REVALIDATE_VERCEL_BYPASS_SECRET=undefined;
  assert.equal(await checkPublicSiteRevalidation(),"failed");
  assert.equal(calls.length,1);
  env.REVALIDATE_UPSTREAM_URL=undefined;
  assert.equal(await checkPublicSiteRevalidation(),"revalidated");
  assert.equal(calls[1].url,"https://staging.nmdc-feed.id/api/revalidate");
  assert.equal((calls[1].init.headers as Record<string,string>)["x-vercel-protection-bypass"],undefined);
});
