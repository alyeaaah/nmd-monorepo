// Actual Next production build, fixture API & disposable DB only.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp,mkdir,writeFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const db=new URL(process.env.DATABASE_URL);assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/issue85_[a-z0-9_]+$/);
const base="http://127.0.0.1:5173",api="http://127.0.0.1:8185",output=process.env.RUNNER_TEMP||"/tmp/issue85-evidence";
await mkdir(output,{recursive:true});const profile=await mkdtemp(join(tmpdir(),"issue85-chrome-"));
const children=[];function run(cmd,args,env=process.env){const p=spawn(cmd,args,{env,stdio:cmd==="pnpm"?["ignore","inherit","inherit"]:"ignore",detached:true});children.push(p);return p;}
run("pnpm",["--filter","backend-api","exec","node","--import","tsx","tests/news-body-search-ui-fixture.ts"]);
run("pnpm",["--filter","public-site","exec","next","start","-H","127.0.0.1","-p","5173"],{...process.env,NODE_ENV:"production"});
run(process.env.CHROME_BIN||"/usr/bin/google-chrome-stable",["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9286",`--user-data-dir=${profile}`,"about:blank"]);
let ws,seq=0,checks=0;const pending=new Map();
function check(value,label){assert.ok(value,label);checks++;console.log("PASS "+label);}
async function until(fn,label,ms=30000){const end=Date.now()+ms;while(Date.now()<end){try{if(await fn())return;}catch{}await sleep(100);}throw Error("Timeout "+label);}
function cdp(method,params={},sessionId){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timeout"));},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});}
async function evaluate(s,expression){const r=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},s);if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;}
async function browser(){const {browserContextId}=await cdp("Target.createBrowserContext");const {targetId}=await cdp("Target.createTarget",{url:"about:blank",browserContextId});const {sessionId}=await cdp("Target.attachToTarget",{targetId,flatten:true});await cdp("Page.enable",{},sessionId);await cdp("Runtime.enable",{},sessionId);await cdp("Network.enable",{},sessionId);await cdp("Network.setBlockedURLs",{urls:["https://*","http://localhost:*"]},sessionId);await cdp("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false},sessionId);await cdp("Page.bringToFront",{},sessionId);return sessionId;}
async function html(path){const r=await fetch(base+path,{redirect:"manual"});return {status:r.status,body:await r.text()};}
async function mutate(action){const r=await fetch(api+"/__issue85/action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action})});assert.equal(r.status,200);}
async function nav(s,path){await cdp("Page.navigate",{url:base+path},s);await until(()=>evaluate(s,`location.pathname===${JSON.stringify(new URL(base+path).pathname)} && document.querySelector("h1")!==null`),"page navigation");}
async function screen(s,name){await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));}
try{
 await until(async()=>(await fetch(api+"/__issue85")).ok,"fixture ready");
 await until(async()=>(await fetch(base+"/")).ok,"Next");
 await until(async()=>(await fetch("http://127.0.0.1:9286/json/version")).ok,"Chrome");
 const ver=await(await fetch("http://127.0.0.1:9286/json/version")).json();ws=new WebSocket(ver.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.addEventListener("open",r,{once:true});ws.addEventListener("error",j,{once:true});});
 ws.addEventListener("message",e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}});
 const f=await (await fetch(api+"/__issue85")).json();
 const path="/news?q="+encodeURIComponent(f.marker)+"&categoryId="+f.categoryId;
 const session=await browser();await nav(session,path);
 await until(()=>evaluate(session,'document.body.innerText.includes("10 stories found.")'),"search result count");
 check(await evaluate(session,`document.body.innerText.includes(${JSON.stringify(f.first.title)})`),"body-only term matches published story");
 check(await evaluate(session,`!document.body.innerText.includes(${JSON.stringify(f.draft.title)})&&!document.body.innerText.includes(${JSON.stringify(f.sibling.title)})`),"draft and sibling category excluded");
 check(await evaluate(session,`document.querySelector('input[name="q"]')?.value===`+JSON.stringify(f.marker)),"search input retained");
 check(await evaluate(session,'document.documentElement.scrollWidth<=innerWidth'),"mobile search layout");
 await screen(session,"body-search-mobile");
 await until(()=>evaluate(session,`Boolean(document.querySelector('a[rel="next"]'))`),"page link");
 check(await evaluate(session,`document.querySelector('a[rel="next"]').href.includes("categoryId=${f.categoryId}")`),"pagination preserves category");
 await evaluate(session,`document.querySelector('a[rel="next"]').click()`);
 await until(()=>evaluate(session,'new URLSearchParams(location.search).get("page")==="2"'),"page 2 navigation");
 await until(()=>evaluate(session,`document.body.innerText.includes(${JSON.stringify(f.last.title)})`),"page 2 story");
 check(true,"page 2 stable body search");
 await cdp("Page.reload",{},session);await until(()=>evaluate(session,`document.body.innerText.includes(${JSON.stringify(f.last.title)})`),"reload page 2");
 check(await evaluate(session,'new URLSearchParams(location.search).get("q")==='+JSON.stringify(f.marker)),"reload preserves body query");
 await mutate("withdraw");
 const refreshed=await fetch(api+"/api/v1/public/news?q="+encodeURIComponent(f.marker)+"&categoryId="+f.categoryId+"&page=2&pageSize=9",{cache:"no-store"});
 const searchAfter=await refreshed.json();assert.equal(searchAfter.meta.total,9);assert.deepEqual(searchAfter.data,[]);
 await cdp("Page.reload",{},session);
 await until(()=>evaluate(session,'document.body.innerText.includes("9 stories found.")'),"fresh reader search count");
 check(await evaluate(session,`!document.body.innerText.includes(${JSON.stringify(f.last.title)})`),"withdrawal removes old match without cache refresh");
 console.log(`ISSUE85_BROWSER_PASS ${checks} checks`);
}finally{if(ws)ws.close();for(const p of children.reverse())try{process.kill(-p.pid,"SIGTERM");}catch{}await sleep(500);await rm(profile,{recursive:true,force:true});}
