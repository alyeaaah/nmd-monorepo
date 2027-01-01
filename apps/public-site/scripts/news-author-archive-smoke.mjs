// Actual Next production build, fixture API & disposable DB only.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp,mkdir,writeFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const db=new URL(process.env.DATABASE_URL);assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/issue87_[a-z0-9_]+$/);
const base="http://127.0.0.1:5173",api="http://127.0.0.1:8185",output=process.env.RUNNER_TEMP||"/tmp/issue87-evidence";
await mkdir(output,{recursive:true});const profile=await mkdtemp(join(tmpdir(),"issue87-chrome-"));
const children=[];function run(cmd,args,env=process.env){const p=spawn(cmd,args,{env,stdio:cmd==="pnpm"?["ignore","inherit","inherit"]:"ignore",detached:true});children.push(p);return p;}
run("pnpm",["--filter","backend-api","exec","node","--import","tsx","tests/news-author-archive-fixture.ts"]);
run("pnpm",["--filter","public-site","exec","next","start","-H","127.0.0.1","-p","5173"],{...process.env,NODE_ENV:"production"});
run(process.env.CHROME_BIN||"/usr/bin/google-chrome-stable",["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9286",`--user-data-dir=${profile}`,"about:blank"]);
let ws,seq=0,checks=0;const pending=new Map();
function check(value,label){assert.ok(value,label);checks++;console.log("PASS "+label);}
async function until(fn,label,ms=30000){const end=Date.now()+ms;while(Date.now()<end){try{if(await fn())return;}catch{}await sleep(100);}throw Error("Timeout "+label);}
function cdp(method,params={},sessionId){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timeout"));},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});}
async function evaluate(s,expression){const r=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},s);if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;}
async function browser(){const {browserContextId}=await cdp("Target.createBrowserContext");const {targetId}=await cdp("Target.createTarget",{url:"about:blank",browserContextId});const {sessionId}=await cdp("Target.attachToTarget",{targetId,flatten:true});await cdp("Page.enable",{},sessionId);await cdp("Runtime.enable",{},sessionId);await cdp("Network.enable",{},sessionId);await cdp("Network.setBlockedURLs",{urls:["https://*","http://localhost:*"]},sessionId);await cdp("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false},sessionId);await cdp("Page.bringToFront",{},sessionId);return sessionId;}
async function html(path){const r=await fetch(base+path,{redirect:"manual"});return {status:r.status,body:await r.text()};}
async function mutate(action){const r=await fetch(api+"/__issue87/action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action})});assert.equal(r.status,200);}
async function nav(s,path){await cdp("Page.navigate",{url:base+path},s);await until(()=>evaluate(s,`location.pathname===${JSON.stringify(new URL(base+path).pathname)} && document.querySelector("h1")!==null`),"page navigation");}
async function screen(s,name){await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));}
try{
 await until(async()=>(await fetch(api+"/__issue87")).ok,"fixture ready");
 await until(async()=>(await fetch(base+"/")).ok,"Next");
 await until(async()=>(await fetch("http://127.0.0.1:9286/json/version")).ok,"Chrome");
 const ver=await(await fetch("http://127.0.0.1:9286/json/version")).json();ws=new WebSocket(ver.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.addEventListener("open",r,{once:true});ws.addEventListener("error",j,{once:true});});
 ws.addEventListener("message",e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}});
 const f=await (await fetch(api+"/__issue87")).json(),path="/authors/"+f.author.slug,article="/news/"+f.first.slug;
 const s=await browser();await nav(s,path);
 await until(()=>evaluate(s,`document.querySelector("h1")?.textContent===${JSON.stringify(f.author.displayName)}`),"author title");
 check(await evaluate(s,`document.body.innerText.includes(${JSON.stringify(f.author.bio)})`),"public biography visible");
 check(await evaluate(s,'document.querySelector("nav[aria-label=\\\"Author pagination\\\"] a[rel=next]")?.getAttribute("href").endsWith("?page=2")'),"pagination link");
 check(await evaluate(s,'document.querySelector("link[rel=canonical]")?.href.endsWith('+JSON.stringify(path)+')'),"canonical author page");
 check(await evaluate(s,"document.documentElement.scrollWidth<=innerWidth"),"author mobile no horizontal overflow");await screen(s,"author-archive-mobile");
 await evaluate(s,'document.querySelector("nav[aria-label=\\\"Author pagination\\\"] a[rel=next]").click()');
 await until(()=>evaluate(s,'location.search==="?page=2"'),"page 2 nav");
 await until(()=>evaluate(s,`document.body.innerText.includes(${JSON.stringify(f.last.title)})`),"page 2 story");
 check(await evaluate(s,`!document.body.innerText.includes(${JSON.stringify(f.first.title)})`),"page 2 distinct story");
 check(await evaluate(s,'document.querySelector("link[rel=canonical]")?.href.endsWith("?page=2")'),"canonical page 2");
 check((await html("/authors/"+f.empty.slug)).body.includes("No published stories by this author yet."),"empty active archive");
 check((await html("/authors/"+f.inactive.slug)).status===404,"inactive profile 404");
 check((await html("/authors/unknown-"+f.author.slug)).status===404,"unknown profile 404");
 const pageBody=(await html(path)).body;
 check(!pageBody.includes(f.author.id)&&!pageBody.includes("authorUserId")&&!pageBody.includes(f.draft.title),"rendered HTML excludes profile IDs, staff and drafts");
 await nav(s,article);
 await until(()=>evaluate(s,`Array.from(document.querySelectorAll("a[href]")).some(a=>a.getAttribute("href")===${JSON.stringify(path)}&&a.textContent===${JSON.stringify(f.author.displayName)})`),"article byline link");
 check(true,"approved article links current author");await screen(s,"author-byline-mobile");
 const map1=(await html("/sitemap.xml")).body;check(map1.includes(path)&&!map1.includes("/authors/"+f.inactive.slug),"sitemap only active authors");
 await mutate("withdraw");const page2=(await html(path+"?page=2")).body;check(page2.includes("No published stories on this page.")&&!page2.includes(f.last.title),"withdrawal removed from page 2");
 await mutate("deactivate");check((await html(path)).status===404,"deactivated author page is 404 immediately");
 const after=(await html(article)).body;check(after.includes(f.author.displayName)&&!after.includes('href="'+path+'"'),"after deactivation cached article keeps text-only byline");
 check(!(await html("/sitemap.xml")).body.includes(path),"sitemap removes inactive identity");
 console.log(`ISSUE87_BROWSER_PASS ${checks} checks`);
}finally{if(ws)ws.close();for(const p of children.reverse())try{process.kill(-p.pid,"SIGTERM");}catch{}await sleep(500);await rm(profile,{recursive:true,force:true});}
