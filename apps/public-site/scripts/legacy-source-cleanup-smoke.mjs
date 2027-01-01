/**
 * Local-only test of the built public site against its synthetic API fixture.
 * Run after building with the loopback URLs and a cold .next cache.
 * This does not use credentials, a real database, or remote media.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";

const site = "http://127.0.0.1:5173";
const api = "http://127.0.0.1:8081";
const upstream = "http://127.0.0.1:8082";
const secret = "local-only-synthetic-revalidation-secret";
const env = { ...process.env, NEXT_PUBLIC_PUBLIC_URL: site, NEXT_PUBLIC_API_URL: api, API_UPSTREAM_URL: api, REVALIDATE_SECRET: secret };
const mode = process.env.NEXT_PUBLIC_TEST_SHOW_PRODUCTS === "1";
const obsolete = /\b(?:boska|herbacough|konos|stimuno)\b/i;
let checks = 0;
const check = (test, label) => { assert.ok(test, label); console.log("PASS", label); checks++; };
const children = [];
let offline = true;
let outages = 0;
const proxy = createServer(async (req, res) => {
  const path = new URL(req.url ?? "/", api);
  if (offline) {
    outages++;
    res.writeHead(503, {"Content-Type":"application/json","Cache-Control":"no-store"}).end(JSON.stringify({message:"Synthetic API outage"}));
    return;
  }
  try {
    const target = new URL(path.pathname + path.search, upstream);
    const response = await fetch(target, { redirect:"manual" });
    res.writeHead(response.status, {"Content-Type":response.headers.get("content-type") ?? "application/octet-stream","Cache-Control":"no-store"});
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(503, {"Cache-Control":"no-store"}).end("Synthetic fixture unavailable");
  }
});
function launch(cmd, args, options) {
  const p = spawn(cmd, args, { env: options, stdio:"inherit", detached:true });
  children.push(p);
  return p;
}
async function waitFor(fn, label) {
  let caught;
  for (let i=0; i<80; i++) {
    try { if (await fn()) return; } catch (err) { caught = err; }
    await delay(500);
  }
  throw new Error("Timed out: "+label+" "+(caught?.message??""));
}
async function page(path) {
  const response = await fetch(site + path, { redirect:"manual", signal:AbortSignal.timeout(15000) });
  const html = await response.text();
  check(!obsolete.test(html), "no legacy product sample in "+path+" HTTP "+response.status);
  return {response, html};
}
async function refresh() {
  const r = await fetch(site+"/api/revalidate", {method:"POST",headers:{"content-type":"application/json","x-revalidate-secret":secret},body:JSON.stringify({tags:["news","products","catalog-settings"],paths:["/","/news","/products","/news/synthetic-article-with-thumbnail","/products/9701"]})});
  assert.equal(r.status,200);
}
try {
  await new Promise((resolve,reject)=>{proxy.once("error",reject);proxy.listen(8081,"127.0.0.1",resolve);});
  launch(process.execPath,["apps/public-site/scripts/mock-public-api.mjs"],{...env,PORT:"8082"});
  launch("pnpm",["--filter","public-site","start"],env);
  await waitFor(async()=> (await fetch(site+"/about")).ok,"Next server");
  for (const path of ["/api/v1/public/news","/api/v1/public/news/lead","/api/v1/public/products","/api/v1/public/products/9701","/fixtures/upload/v1/cover.png"]) {
    const r=await fetch(api+path);
    check(r.status===503,"direct fixture unavailable "+path);
  }
  const root=await page("/");
  const news=await page("/news?q=cleanup-outage");
  const products=await page("/products?q=cleanup-outage");
  const detail=await page("/products/9701");
  check(root.response.ok && root.html.includes("News is temporarily unavailable"),"homepage shows real outage, not invented article");
  check(news.response.ok && news.html.includes("News is temporarily unavailable"),"archive shows real outage");
  check(!root.html.includes("Synthetic homepage lead") && !news.html.includes("Synthetic homepage lead"),"no fixture article when API unavailable");
  check(!products.html.includes("Synthetic internal catalog item") && !detail.html.includes("Synthetic internal catalog item"),"no fake product fallback during outage");
  check(outages>5,"actual server queries reached disabled API");
  for (const [path,dest,status] of [["/about/dexa-nigeria","/about",307],["/about/dexa-international","/about/editorial",307],["/our-impact","/about",308],["/science-quality","/about/editorial",308]]) {
    const r=await fetch(site+path,{redirect:"manual"});
    check(r.status===status && new URL(r.headers.get("location"),site).pathname===dest,"legacy redirect "+path);
  }
  const contact=await page("/contact");
  check(contact.response.ok && contact.html.includes("professional profile verification and access") && contact.html.includes("/nmd-access"),"neutral contact copy preserves professional access pending decision");
  offline=false;
  await waitFor(async()=> (await fetch(api+"/api/v1/public/news/lead")).ok,"restored synthetic upstream");
  const fixtureNews=await (await fetch(api+"/api/v1/public/news/lead")).json();
  const fixtureProduct=await (await fetch(api+"/api/v1/public/products/9701")).json();
  check(fixtureNews.data.id==="8101" && fixtureProduct.data.id==="9701","direct API returns unchanged synthetic IDs");
  await refresh();
  await waitFor(async()=> (await (await fetch(site+"/")).text()).includes("Synthetic homepage lead"),"homepage refreshed");
  const restored=await page("/");
  check(restored.response.ok && restored.html.includes("Synthetic homepage lead"),"approved story restored");
  const archive=await page("/news");
  check(archive.response.ok && archive.html.includes("News, stories, and insights.") && archive.html.includes("Discover published news, stories, and insights on NMDC Feed.") && !archive.html.includes("News, health information"),"neutral news heading and metadata");
  const cover=await page("/news/synthetic-article-with-thumbnail");
  check(cover.response.ok && cover.html.includes("/fixtures/upload/") && cover.html.includes("cover.png"),"live fixture article preserves uploaded media URL");
  const image=await fetch(api+"/fixtures/upload/v1/cover.png");
  check(image.ok && image.headers.get("content-type")==="image/png" && (await image.arrayBuffer()).byteLength>0,"stored image bytes resolve after recovery");
  const listing=await page("/products");
  const item=await page("/products/9701");
  if (mode) {
    check(listing.response.ok && listing.html.includes("Synthetic internal catalog item"),"approved product listing restored");
    check(item.response.ok && item.html.includes("Synthetic internal catalog item"),"approved product detail restored");
    const external=await page("/products/9702");
    check(external.response.ok && external.html.includes("Synthetic external catalog item"),"approved external catalog detail restored");
  } else {
    check(listing.response.status===404 && item.response.status===404 && !listing.html.includes("Synthetic internal catalog item"),"disabled catalog remains hidden after recovery");
  }
  console.log("Legacy source cleanup smoke:",checks,"checks; catalog",mode?"ON":"OFF");
} finally {
  await new Promise(resolve=>{proxy.closeAllConnections();proxy.close(resolve);});
  for (const p of children.reverse()) { try {process.kill(-p.pid,"SIGTERM");} catch {} }
}
