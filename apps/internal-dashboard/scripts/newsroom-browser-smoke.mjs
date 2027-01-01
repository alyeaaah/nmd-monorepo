// Run against isolated, synthetic API and built Vite app only (no real account).
// Build: VITE_API_URL=http://127.0.0.1:8185 VITE_PUBLIC_URL=http://127.0.0.1:4185 VITE_DASHBOARD_URL=http://127.0.0.1:4185 pnpm --filter internal-dashboard build
// Run from repo root: CHROME_BIN=/path/to/chromium RUNNER_TEMP=/tmp/evidence node apps/internal-dashboard/scripts/newsroom-browser-smoke.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const base = "http://127.0.0.1:4185";
const api = "http://127.0.0.1:8185";
const output = process.env.RUNNER_TEMP || "/tmp";
const publicBase = "http://127.0.0.1:5173";
const checkPublic = process.env.LEAD_PUBLIC_SMOKE === "1";
const testSecret = "local-only-homepage-lead-smoke-secret";
let leadId = "13";
let leadFailure = false;
let failLoadLead = false;
const withdrawn = new Set();
let writes = 0;
let leadHold = null;
const now = new Date().toISOString();
const editor = ["dashboard.view", "news.view", "news.create", "news.update", "news.publish"];
const reporter = ["dashboard.view", "news.view", "news.create", "news.update"];
const admin = ["dashboard.view", "cms_staff.view", "roles.view"];
const categoryEditor = ["dashboard.view","news.view","news.update","news_categories.view","news_categories.update","news_categories.delete"];
const section = {id:"410",slug:"synthetic-section",name:"Synthetic section",description:null,status:true,createdAt:now,updatedAt:now,deletedAt:null};
const replacementSection = {id:"411",slug:"replacement-section",name:"Replacement section",description:null,status:true,createdAt:now,updatedAt:now,deletedAt:null};
let sectionReferences = 2;
let sectionRetired = false;
let permissions = editor;
let roles = ["synthetic_staff"];
let disabled = false;
let failReview = false;
let empty = false;
let hold = null;
let requestLog = [];
const fixtures = Array.from({ length: 24 }, (_, index) => {
  const publicationStatus = index < 12 ? "DRAFT" : "PUBLISHED";
  const reviewState = index < 7 ? "SUBMITTED" : index < 12 ? "DRAFT" : "APPROVED";
  return { id: String(index+1), revisionVersion: 1, reviewState, publicationStatus,
    title: `Synthetic article ${index+1}`, categoryId: null, category: null, author: null,
    content: null, thumbnailUrl: null, thumbnailPublicId: null, metaDescription: "Published synthetic summary", slug: `synthetic-story-${index+1}`,
    publishedAt: publicationStatus === "PUBLISHED" ? now : null, createdAt: now, updatedAt: now, deletedAt: null };
});
async function refreshPublic() {
  if (!checkPublic) return;
  const result = await fetch(publicBase + "/api/revalidate", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-revalidate-secret": testSecret },
    body: JSON.stringify({ tags: ["news"] }),
  });
  assert.ok(result.ok, "synthetic backend revalidation request must succeed");
}
const liveRows = () => empty ? [] : fixtures.filter(row => row.publicationStatus === "PUBLISHED" && !withdrawn.has(row.id));
const liveLead = () => liveRows().find(row => row.id === leadId) ?? null;
const mock = createServer(async (req,res) => {
  const url = new URL(req.url, api);
  const json = (status, body) => {res.writeHead(status, {
    "Content-Type": "application/json", "Access-Control-Allow-Origin": base,
    "Access-Control-Allow-Credentials": "true", "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS"
  }); res.end(JSON.stringify(body));};
  if (req.method === "OPTIONS") return json(204, null);
  requestLog.push({ method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams) });
  if (url.pathname === "/api/v1/auth/me") {
    if (disabled) return json(401, { message: "Disabled" });
    return json(200, { data: {
      id: "c483e126-1996-4cdb-986c-92a2d8b8500e", email: "synthetic@example.test", name: "Synthetic User",
      avatarUrl: null, authProvider: "credentials", roles, permissions, pendingVerificationPermissions: [],
      nmdVerificationStatus: null, emailVerifiedAt: now
    }});
  }
  if (url.pathname === "/api/v1/admin/news/lead") {
    if (!permissions.includes("news.view")) return json(403, {message:"Forbidden"});
    if (req.method === "GET") {
      if (failLoadLead) return json(500,{message:"Synthetic lead load failure"});
      return json(200,{data:liveLead()});
    }
    if (!permissions.includes("news.publish")) return json(403, {message:"Forbidden"});
    writes += 1;
    if (leadHold) await leadHold;
    if (leadFailure) return json(500,{message:"Synthetic placement failure"});
    let next = null;
    if (req.method === "POST") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      next=JSON.parse(Buffer.concat(chunks).toString()).newsId;
      if (!liveRows().some(row=>row.id===next)) return json(409,{error:"Homepage lead must be a live, approved news story"});
    }
    leadId=next;
    await refreshPublic();
    return json(200,{data:liveLead()});
  }
  if (url.pathname === "/api/v1/public/news/lead") return json(200,{data:liveLead()});
  if (url.pathname === "/api/v1/public/news") {
    const q=url.searchParams, page=Number(q.get("page")??1), pageSize=Number(q.get("pageSize")??20);
    const term=(q.get("q")??"").toLowerCase();
    const items=liveRows().filter(row=>row.title.toLowerCase().includes(term)||row.metaDescription.toLowerCase().includes(term)).sort((a,b)=>Number(b.id)-Number(a.id));
    return json(200,{data:items.slice((page-1)*pageSize,page*pageSize),meta:{page,pageSize,total:items.length}});
  }
  if (url.pathname === "/api/v1/admin/news/categories/options") {
    return json(200, { data: [section, replacementSection].filter(c=>c.status && !c.deletedAt).map(({id,slug,name,status})=>({id,slug,name,status})) });
  }
  if (url.pathname === "/api/v1/admin/news/categories") {
    if (!permissions.includes("news_categories.view")) return json(403,{error:"Forbidden"});
    const data=[section,replacementSection].filter(c=>!c.deletedAt);
    return json(200,{data,meta:{page:1,pageSize:20,total:data.length}});
  }
  if (url.pathname === "/api/v1/admin/news/categories/410") {
    if (req.method==="GET") return json(200,{data:section});
    if (sectionReferences>0) return json(409,{error:`Section is still referenced by ${sectionReferences} stories.`,code:"CATEGORY_IN_USE",categoryId:section.id,referenceCount:sectionReferences});
    sectionRetired=true;
    if(req.method==="DELETE") section.deletedAt=now;
    else section.status=false;
    return json(200,{data:section});
  }
  if (url.pathname === "/api/v1/admin/news") {
    if (!permissions.includes("news.view")) return json(403, { message: "Forbidden" });
    if (hold) await hold;
    const q = url.searchParams;
    if (failReview && q.get("reviewState") === "SUBMITTED") return json(500, { message: "Synthetic partial failure" });
    const page = Number(q.get("page") ?? 1), pageSize = Number(q.get("pageSize") ?? 20);
    const categoryFiltered = q.get("categoryId")==="410";
    const matchedFixtures = categoryFiltered ? [
      {...fixtures[0],title:"Working draft still in section",categoryId:"410",category:{id:section.id,name:section.name,slug:section.slug,status:section.status}},
      {...fixtures[12],title:"Public story with moved working revision",categoryId:"411",category:{id:replacementSection.id,name:replacementSection.name,slug:replacementSection.slug,status:replacementSection.status}},
    ].slice(0,sectionReferences) : fixtures;
    const matches = empty ? [] : matchedFixtures.filter(row =>
      (!q.has("publicationStatus") || row.publicationStatus === q.get("publicationStatus")) &&
      (!q.has("reviewState") || row.reviewState === q.get("reviewState")) &&
      (!q.has("createdFrom") || row.createdAt >= q.get("createdFrom")));
    return json(200, { data: matches.slice((page-1)*pageSize,page*pageSize), meta: { page, pageSize, total: matches.length } });
  }
  return json(404,{message:"No synthetic fixture for this request"});
});
const profile = await mkdtemp(join(tmpdir(), "nmdc-queue-chrome-"));
await mkdir(output,{recursive:true});
const app = spawn("pnpm", ["--filter","internal-dashboard","preview","--host","127.0.0.1","--port","4185"], {stdio:"ignore",detached:true});
const publicApp = checkPublic ? spawn("pnpm", ["--filter","public-site","start"], {stdio:"ignore",detached:true,env:{...process.env, API_UPSTREAM_URL:api, REVALIDATE_SECRET:testSecret}}) : null;
const chrome = spawn(process.env.CHROME_BIN || "/usr/bin/google-chrome-stable", [
  "--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9285",`--user-data-dir=${profile}`,"about:blank"
], {stdio:"ignore",detached:true});
let ws, id=0;
const pending = new Map();
function check(value, label) { assert.ok(value,label); console.log("PASS " + label); }
async function until(fn,label,ms=30000) {
  const end=Date.now()+ms;
  while(Date.now()<end) { try {if(await fn()) return;} catch{} await sleep(150); }
  throw Error("Timeout: "+label);
}
function cdp(method,params={}) {
  const current=++id;
  return new Promise((resolve,reject) => {
    const timer=setTimeout(()=>{pending.delete(current);reject(Error(method+" timeout"));},10000);
    pending.set(current,{resolve,reject,timer});
    ws.send(JSON.stringify({id:current,method,params}));
  });
}
async function evaluate(expression) {
  const response=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
  if(response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result.value;
}
const has = text => evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`);
const screenshot = async name => writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"})).data,"base64"));
async function viewport(width,height) { await cdp("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false}); }
async function navigate(path="/dashboard/") { await cdp("Page.navigate",{url:base+path}); }
async function session(grants, profileRoles=["synthetic_staff"], locked=false,path="/dashboard/") {
  // Unload the prior authenticated app before resetting the synthetic
  // cookie; an in-flight /me from the former page can otherwise redirect
  // the new role fixture to login during navigation.
  await cdp("Page.navigate",{url:"about:blank"});
  await until(()=>evaluate('location.href==="about:blank"'),"prior session unloaded");
  permissions=grants;roles=profileRoles;disabled=locked;requestLog=[];
  await cdp("Network.clearBrowserCookies");
  await cdp("Network.setCookie",{name:"dx_signed_in",value:"1",url:base});
  await navigate(path);
  await until(()=>requestLog.some(r=>r.path==="/api/v1/auth/me"),"fresh session request");
}
function forbiddenRequests() { return requestLog.some(r=>/products|product-categories|nmd-requests|nmd\/profile|hcp/i.test(r.path)); }
async function key(key,code) {
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key,code:key,windowsVirtualKeyCode:code});
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key,code:key,windowsVirtualKeyCode:code});
}
async function clickButton(text, dialog=false) {
  await evaluate(`(() => { const scope = ${dialog ? 'document.querySelector("[role=dialog]")' : 'document.querySelector("#homepage-lead-heading").closest("section")'}; const button = [...scope.querySelectorAll("button")].find(b=>b.textContent.trim()===${JSON.stringify(text)}); if (!button || button.disabled) throw Error("Button unavailable"); button.click(); })()`);
}
async function choose(id) {
  await evaluate(`(() => { const select = document.querySelector('select[aria-label="Published story"]'); select.value=${JSON.stringify(id)}; select.dispatchEvent(new Event("change",{bubbles:true})); })()`);
}
const currentLead = () => evaluate('document.querySelector("#homepage-lead-heading").closest("section").querySelector("p[aria-label]")?.innerText ?? ""');
async function verifyPublic(title) {
  if (!checkPublic) return;
  await until(async()=> {
    const res=await fetch(publicBase);
    const html=await res.text();
    return res.ok && html.match(/id="lead-story-title"[^>]*>([\s\S]*?)<\/h2>/)?.[1].includes(title);
  }, "public homepage refreshed to " + title, 45000);
  console.log("PASS public homepage refreshed to " + title);
}
try {
  await new Promise(resolve=>mock.listen(8185,"127.0.0.1",resolve));
  await until(async()=>(await fetch("http://127.0.0.1:9285/json/version")).ok,"Chrome");
  await until(async()=>(await fetch(base+"/dashboard/")).ok,"Vite");
  const target=await(await fetch("http://127.0.0.1:9285/json/new?about:blank",{method:"PUT"})).json();
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
  ws.addEventListener("message",event=>{const msg=JSON.parse(event.data);const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);if(msg.error)p.reject(Error(msg.error.message));else p.resolve(msg.result);});
  await cdp("Page.enable");await cdp("Network.enable");await viewport(1400,950);
  if (checkPublic) {
    await until(async()=>(await fetch(publicBase)).ok, "Next production app");
    await refreshPublic();
    await verifyPublic("Synthetic article 13");
  }
  let release;
  hold=new Promise(resolve=>{release=resolve;});
  await session(editor);
  await until(()=>evaluate('document.querySelectorAll("[role=status][aria-label^=Loading]").length === 3'),"three loading states");
  check(await evaluate('location.pathname.endsWith("/overview")'),"editor first permitted landing");
  await screenshot("newsroom-loading");
  release();hold=null;
  await until(()=>evaluate('document.querySelectorAll("section p[aria-label$=total]").length===3'),"editor server totals");
  check(await evaluate('document.querySelector("#queue-drafts").closest("section").querySelector("p[aria-label]").innerText==="12" && document.querySelector("#queue-review").closest("section").querySelector("p[aria-label]").innerText==="7" && document.querySelector("#queue-published").closest("section").querySelector("p[aria-label]").innerText==="12"'),"server totals differ from preview size");
  check(requestLog.some(r=>r.query.sortBy==="publishedAt") && requestLog.some(r=>r.query.reviewState==="SUBMITTED"),"correct sort and review filters sent");
  check(!forbiddenRequests(),"editor did not request product or NMD data");
  await screenshot("newsroom-editor-desktop");
  const preview=requestLog.find(r=>r.query.reviewState==="SUBMITTED").query;
  // Use real keyboard focus/Enter on the review-queue link.
  await evaluate('document.querySelector("#queue-review").parentElement.querySelector("a").focus()');
  check(await evaluate('document.activeElement.textContent.includes("View all awaiting review")'),"queue link keyboard focus");
  await key("Enter",13);
  await until(()=>has("Showing 7 of 7 data"),"full linked list count");
  const full=requestLog.findLast(r=>r.path==="/api/v1/admin/news" && r.query.pageSize==="20").query;
  check(full.reviewState===preview.reviewState && full.createdFrom===preview.createdFrom && full.sortBy===preview.sortBy,"linked list sends identical queue filters");
  // Exercise a second page with a small page size and compare count.
  await navigate("/dashboard/news?"+new URLSearchParams({...full,page:"2",pageSize:"3"}));
  await until(()=>has("Showing 3 of 7 data"),"second page");
  check(!forbiddenRequests(),"full list and page did not request unrelated records");
  await viewport(390,844);
  await session(reporter);
  await until(()=>has("Showing 3 of 12"),"reporter queues");
  check(!await has("Awaiting review") && !requestLog.some(r=>r.query.reviewState==="SUBMITTED") && !forbiddenRequests(),"reporter lacks approval queue");
  check(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),"mobile width has no horizontal overflow");
  await screenshot("newsroom-reporter-mobile");
  await viewport(1400,950);
  await session(admin);
  await until(()=>has("No newsroom queues available"),"staff admin no newsroom grant");
  check(!requestLog.some(r=>r.path==="/api/v1/admin/news")&&!forbiddenRequests(),"staff admin has no unauthorized requests");
  await screenshot("newsroom-staff-admin");
  await navigate("/dashboard/news");
  await until(()=>has("Forbidden"),"unauthorized direct link");
  check(!requestLog.some(r=>r.path==="/api/v1/admin/news"),"direct link did not fetch news");
  await session([...editor,"nmd_profile.view"],["synthetic_staff","nmd_access"]);
  await until(()=>has("Showing 3 of 7"),"mixed user queues");
  check(!forbiddenRequests(),"mixed user without NMD request grant made no unrelated requests");
  // Even a stale client grants response cannot resurrect an unregistered professional module.
  check(!await has("NMD Access") && !await has("NMD Portal"),"retired professional selectors absent");
  for(const path of ["/dashboard/nmd/overview","/dashboard/nmd/profile","/dashboard/nmd-requests","/dashboard/nmd-requests/1"]) {
    await navigate(path);
    await until(()=>has("Dashboard page not found"),"retired direct destination "+path);
    check(!forbiddenRequests(),"retired path made no professional API requests "+path);
  }
  await session(["nmd_dashboard.view","nmd_profile.view","nmd_requests.view"],["nmd_access"]);
  await until(()=>has("No dashboard access"),"legacy-only session has zero routes");
  check(!forbiddenRequests()&&!await has("NMD Portal")&&await evaluate('![...document.querySelectorAll("header button")].some(b=>b.innerText.trim()==="NMDC CMS")'),"old-only client cannot discover retired UI or CMS entry");
  await screenshot("professional-retired-no-access");

  await session([]);
  await until(()=>has("No dashboard access"),"no grants");
  check(!requestLog.some(r=>r.path==="/api/v1/admin/news"),"no-grant user made no queue requests");
  await session([],["synthetic_staff"],true);
  await until(()=>evaluate('location.pathname==="/auth/login"'),"disabled user redirected");
  check(!requestLog.some(r=>r.path==="/api/v1/admin/news"),"disabled no queue access");
  empty=true;
  await session(editor);
  await until(()=>has("No drafts"),"empty state");
  check(await evaluate('document.querySelector("#queue-drafts").closest("section").querySelector("p[aria-label]").innerText==="0"'),"zero total rendered");
  await screenshot("newsroom-empty");
  empty=false;failReview=true;
  await session(editor);
  await until(()=>has("Unable to load awaiting review"),"partial failure",45000);
  check(await has("Showing 3 of 12"),"other queues remain visible on failure");
  await screenshot("newsroom-partial-error");
  failReview=false;
  await evaluate('document.querySelector("#queue-review").closest("section").querySelector("button").click()');
  await until(()=>has("Showing 3 of 7"),"retry recovery");
  // Homepage lead controls: real compiled dashboard, synthetic approved feed.
  await until(async()=>await currentLead()==="Synthetic article 13","current lead");
  await until(()=>evaluate(`document.querySelector('select[aria-label="Published story"]')?.options.length>2`),"eligible options");
  check(await evaluate(`[...document.querySelector('select[aria-label="Published story"]').options].every(o=>!o.value || Number(o.value)>12)`),"only public approved candidates are listed");
  await choose("14");
  await clickButton("Replace homepage lead");
  await until(()=>has("Replace homepage lead?"),"replace confirmation");
  await screenshot("lead-confirm-replacement");
  await clickButton("Cancel",true);
  check(writes===0 && await currentLead()==="Synthetic article 13","cancel does not mutate");
  await until(()=>evaluate(`!document.querySelector('[role="dialog"]') && [...document.querySelector("#homepage-lead-heading").closest("section").querySelectorAll("button")].some(b=>b.textContent.trim()==="Replace homepage lead"&&!b.disabled)`),"confirmation closed and replacement enabled");
  // Keyboard focus reaches the native action; Space activates it. The in-flight guard prevents duplicate clicks.
  await evaluate(`[...document.querySelector("#homepage-lead-heading").closest("section").querySelectorAll("button")].find(b=>b.textContent.trim()==="Replace homepage lead").focus()`);
  check(await evaluate('document.activeElement.textContent.trim()==="Replace homepage lead"'),"replacement button accepts keyboard focus");
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:" ",code:"Space",windowsVirtualKeyCode:32,nativeVirtualKeyCode:32,text:" "});
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:" ",code:"Space",windowsVirtualKeyCode:32,nativeVirtualKeyCode:32});
  await until(()=>has("Replace homepage lead?"),"keyboard confirmation");
  let releaseWrite;
  leadHold=new Promise(resolve=>{releaseWrite=resolve;});
  await clickButton("Replace lead",true);
  await until(async()=>writes===1 || await has("Could not update homepage lead"),"first write");
  if (writes!==1) throw Error("Lead mutation failed before request: "+await evaluate('document.querySelector("#homepage-lead-heading").closest("section").innerText'));
  check(await evaluate(`[...document.querySelector("#homepage-lead-heading").closest("section").querySelectorAll("button")].find(b=>b.textContent.trim()==="Replace homepage lead")?.disabled`),"replacement disabled while pending");
  await evaluate(`[...document.querySelector("#homepage-lead-heading").closest("section").querySelectorAll("button")].find(b=>b.textContent.trim()==="Replace homepage lead")?.click()`);
  check(await currentLead()==="Synthetic article 13","pending mutation does not optimistically change lead");
  releaseWrite();leadHold=null;
  await until(async()=>await currentLead()==="Synthetic article 14","replacement");
  check(writes===1,"one replacement request");
  await screenshot("lead-replaced-desktop");
  await verifyPublic("Synthetic article 14");
  await session(reporter);
  await until(async()=>await currentLead()==="Synthetic article 14","reporter current lead after refresh");
  check(!await has("Replace homepage lead") && !await has("Clear homepage lead") && !requestLog.some(r=>r.path==="/api/v1/public/news"),"reporter can view, no controls or candidate query");
  await session(editor);
  await until(async()=>await currentLead()==="Synthetic article 14","editor refresh");
  await until(()=>evaluate(`document.querySelector('select[aria-label="Published story"]')?.options.length>2`),"candidates refreshed");
  await choose("15");
  withdrawn.add("15");
  await clickButton("Replace homepage lead");
  await until(()=>has("Replace homepage lead?"),"stale selection confirmation");
  await clickButton("Replace lead",true);
  await until(()=>has("That story is no longer public"),"withdrawal conflict");
  check(await currentLead()==="Synthetic article 14" && leadId==="14","stale selection retains existing lead");
  await screenshot("lead-withdrawal-conflict");
  await verifyPublic("Synthetic article 14");
  await until(()=>evaluate(`![...document.querySelector('select[aria-label="Published story"]').options].some(o=>o.value==="15")`),"withdrawn candidate removed");
  await choose("16");
  leadFailure=true;
  await clickButton("Replace homepage lead");
  await until(()=>has("Replace homepage lead?"),"failure confirmation");
  await clickButton("Replace lead",true);
  await until(()=>has("Could not update homepage lead"),"mutation error");
  check(await currentLead()==="Synthetic article 14","other API failure retains existing lead");
  leadFailure=false;
  await clickButton("Clear homepage lead");
  await until(()=>has("Clear homepage lead?"),"clear confirmation");
  await clickButton("Clear lead",true);
  await until(()=>has("No curated lead."),"cleared state");
  check(leadId===null,"clear only removes placement");
  await screenshot("lead-cleared");
  await verifyPublic("Synthetic article 24");
  await session(editor);
  await until(()=>has("No curated lead."),"dashboard refresh after clear");
  await until(()=>evaluate(`document.querySelector('select[aria-label="Published story"]')?.options.length>2`),"empty lead candidates");
  await choose("16");
  await clickButton("Set homepage lead");
  await until(()=>has("Set homepage lead?"),"set confirmation");
  await clickButton("Set lead",true);
  await until(async()=>await currentLead()==="Synthetic article 16","set from empty");
  await verifyPublic("Synthetic article 16");
  await viewport(390,844);
  check(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),"lead mobile width has no overflow");
  await screenshot("lead-mobile");
  failLoadLead=true;
  await session(editor);
  await until(()=>has("Unable to load current homepage lead"),"lead load error");
  check(await evaluate(`[...document.querySelector("#homepage-lead-heading").closest("section").querySelectorAll("button")].find(b=>b.textContent.trim()==="Set homepage lead")?.disabled`),"mutation blocked while current lead unknown");
  failLoadLead=false;
  await clickButton("Retry lead");
  await until(async()=>await currentLead()==="Synthetic article 16","lead retry");
  // Category retirement conflicts show the actual count and a filtered
  // link even when a published story only references the old live section.
  await viewport(1400,950);
  await session(categoryEditor, ["synthetic_staff"],false,"/dashboard/news-categories");
  await until(()=>has("Synthetic section"),"category list");
  await evaluate(`document.querySelector('button[aria-label="Delete Synthetic section"]').click()`);
  await until(()=>has("Delete Synthetic section?"),"category deletion confirm");
  await clickButton("Delete",true);
  await until(()=>has("Cannot retire this section: 2 stories still use it."),"deletion conflict");
  check(!sectionRetired && section.status && !section.deletedAt,"conflict keeps category active");
  await screenshot("section-delete-conflict");
  await evaluate(`[...document.querySelectorAll("a")].find(a=>a.textContent.trim()==="View stories using this section").focus()`);
  check(await evaluate('document.activeElement.textContent.trim()==="View stories using this section"'),"reassignment link keyboard focus");
  await key("Enter",13);
  await until(()=>has("Showing 2 of 2 data"),"filtered stories");
  check(await evaluate('new URLSearchParams(location.search).get("categoryId")==="410"'),"conflict link targets exact category");
  check(await has("Public story with moved working revision"),"filtered list includes live-only reference");
  await navigate("/dashboard/news-categories/410/edit");
  await until(()=>has("Edit Category"),"category edit");
  await until(()=>evaluate(`document.querySelector('button[role="switch"][aria-label="Category status"]')!==null`),"category status control");
  await evaluate(`document.querySelector('button[role="switch"][aria-label="Category status"]').click()`);
  const clickSave=()=>evaluate(`[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Save").click()`);
  await clickSave();
  await until(()=>has("Cannot retire this section: 2 stories still use it."),"deactivation conflict");
  await viewport(390,844);
  check(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),"retirement conflict mobile no overflow");
  await screenshot("section-deactivate-conflict-mobile");
  check(section.status && !section.deletedAt,"failed save didn't change stored category");
  sectionReferences=0;
  await clickSave();
  await until(()=>evaluate('location.pathname==="/dashboard/news-categories"'),"successful category retire");
  check(sectionRetired && !section.status,"retry succeeds only after reassignment");
  await viewport(1400,950);
  await screenshot("section-retired");
  await evaluate(`document.querySelector('button[aria-label="Delete Synthetic section"]').click()`);
  await until(()=>has("Delete Synthetic section?"),"empty deletion confirm");
  await clickButton("Delete",true);
  await until(()=>evaluate(`!document.querySelector('button[aria-label="Delete Synthetic section"]')`),"empty category deleted");
  check(!!section.deletedAt,"empty category may be deleted");
  console.log("Newsroom, homepage lead and category retirement browser smoke completed.");
} catch (error) {
  try { await screenshot("lead-diagnostic-failure"); console.log(await evaluate('document.body.innerText.slice(0,1800)')); } catch {}
  throw error;
} finally {
  ws?.close(); mock.closeAllConnections(); mock.close();
  for(const child of [app,chrome,publicApp].filter(Boolean)) try{process.kill(-child.pid,"SIGTERM");}catch{}
  await sleep(300);await rm(profile,{recursive:true,force:true});
}
