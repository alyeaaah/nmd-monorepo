// Actual Next production build, fixture API & disposable DB only.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp,mkdir,writeFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const db=new URL(process.env.DATABASE_URL);assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/issue93_[a-z0-9_]+$/);
const base="http://127.0.0.1:5173",api="http://127.0.0.1:8185",output=process.env.RUNNER_TEMP||"/tmp/issue93-evidence";
await mkdir(output,{recursive:true});const profile=await mkdtemp(join(tmpdir(),"issue93-chrome-"));
const children=[];function run(cmd,args,env=process.env){const p=spawn(cmd,args,{env,stdio:cmd==="pnpm"?["ignore","inherit","inherit"]:"ignore",detached:true});children.push(p);return p;}
run("pnpm",["--filter","backend-api","exec","node","--import","tsx","tests/news-video-reader-fixture.ts"]);
run("pnpm",["--filter","public-site","exec","next","start","-H","127.0.0.1","-p","5173"],{...process.env,NODE_ENV:"production"});
run(process.env.CHROME_BIN||"/usr/bin/google-chrome-stable",["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1","--remote-debugging-port=9286",`--user-data-dir=${profile}`,"about:blank"]);
let ws,seq=0,checks=0;const pending=new Map(),requests=[];let holdVideo=false;const PIXEL="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/9sAAAAASUVORK5CYII=";
function check(value,label){assert.ok(value,label);checks++;console.log("PASS "+label);}
async function until(fn,label,ms=30000){const end=Date.now()+ms;while(Date.now()<end){try{if(await fn())return;}catch{}await sleep(100);}throw Error("Timeout "+label);}
function cdp(method,params={},sessionId){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timeout"));},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});}
async function evaluate(s,expression){const r=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},s);if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;}
async function browser(){const {browserContextId}=await cdp("Target.createBrowserContext");const {targetId}=await cdp("Target.createTarget",{url:"about:blank",browserContextId});const {sessionId}=await cdp("Target.attachToTarget",{targetId,flatten:true});await cdp("Page.enable",{},sessionId);await cdp("Runtime.enable",{},sessionId);await cdp("Network.enable",{},sessionId);await cdp("Fetch.enable",{patterns:[{urlPattern:"https://*"}]},sessionId);await cdp("Network.setBlockedURLs",{urls:["http://localhost:*"]},sessionId);await cdp("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false},sessionId);await cdp("Page.bringToFront",{},sessionId);return sessionId;}
async function html(path){const r=await fetch(base+path,{redirect:"manual"});return {status:r.status,body:await r.text()};}
async function mutate(action){const r=await fetch(api+"/__issue93/action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action})});assert.equal(r.status,200);}
async function nav(s,path){await cdp("Page.navigate",{url:base+path},s);await until(()=>evaluate(s,`location.pathname===${JSON.stringify(new URL(base+path).pathname)} && document.querySelector("h1")!==null`),"page navigation");}
async function screen(s,name){await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));}
try{
 await until(async()=>(await fetch(api+"/__issue93")).ok,"fixture ready");
 await until(async()=>(await fetch(base+"/")).ok,"Next");
 await until(async()=>(await fetch("http://127.0.0.1:9286/json/version")).ok,"Chrome");
 const ver=await(await fetch("http://127.0.0.1:9286/json/version")).json();ws=new WebSocket(ver.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.addEventListener("open",r,{once:true});ws.addEventListener("error",j,{once:true});});
 ws.addEventListener("message",e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(m.method==="Fetch.requestPaused"){const url=m.params.request.url;if(url.startsWith("https://www.youtube-nocookie.com/")){requests.push(url);if(holdVideo){setTimeout(()=>{void cdp("Fetch.failRequest",{requestId:m.params.requestId,errorReason:"BlockedByClient"},m.sessionId).catch(()=>{});},12000).unref();return;}}if(url.startsWith("https://assets.fixture.invalid/"))void cdp("Fetch.fulfillRequest",{requestId:m.params.requestId,responseCode:200,responseHeaders:[{name:"Content-Type",value:"image/png"}],body:PIXEL},m.sessionId);else void cdp("Fetch.failRequest",{requestId:m.params.requestId,errorReason:"BlockedByClient"},m.sessionId);}if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}});
 const f=await (await fetch(api+"/__issue93")).json(),article="/news/"+f.published.slug,textPath="/news/"+f.text.slug;
 const htmlBefore=await html(article);
 check(htmlBefore.status===200&&htmlBefore.body.includes(f.video.transcript)&&!htmlBefore.body.includes(f.privateTranscript),"SSR transcript independent of JS and private revision excluded");
 const s=await browser();await nav(s,article);
 await until(()=>evaluate(s,`document.querySelector('[aria-labelledby="article-video-heading"]')!==null`),"video mounted");
 const ready=()=>evaluate(s,`[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Load video player (YouTube)")`);
 await until(ready,"load control ready");
 check(await evaluate(s,`!document.querySelector('iframe[title="YouTube video player"]')`)&&requests.length===0,"no external video before reader click");
 check(await evaluate(s,`document.querySelector('link[rel="canonical"]')?.href.endsWith(${JSON.stringify(article)})`),"canonical article URL");
 check(await evaluate(s,`document.querySelector('img[alt="Synthetic video poster"]')?.getAttribute("src")===${JSON.stringify(f.video.poster.url)}`),"approved poster with alt");
 check(await evaluate(s,"document.documentElement.scrollWidth<=innerWidth+2"),"mobile width");
 const measure=()=>evaluate(s,`document.querySelector('[aria-labelledby="article-video-heading"] figure > div').getBoundingClientRect().height`);
 const initial=await measure();
 await evaluate(s,`document.querySelector('[aria-labelledby="article-video-heading"]').scrollIntoView({block:"start"})`);await sleep(350);await screen(s,"video-poster-mobile");
 // Focus and activate keyboard-only; the third-party request is intercepted.
 await evaluate(s,`[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Load video player (YouTube)").focus()`);
 await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Enter",code:"Enter",windowsVirtualKeyCode:13,text:"\r"},s);await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Enter",code:"Enter",windowsVirtualKeyCode:13},s);
 await until(()=>evaluate(s,`!!document.querySelector('iframe[title="YouTube video player"]')`),"iframe activated");
 await until(()=>requests.length>0,"provider request intercepted locally");
 const src=await evaluate(s,`document.querySelector('iframe[title="YouTube video player"]').src`);const url=new URL(src);
 check(url.origin==="https://www.youtube-nocookie.com"&&url.pathname==="/embed/Example1234"&&url.searchParams.get("autoplay")==="0"&&url.searchParams.get("cc_load_policy")==="1"&&url.searchParams.get("cc_lang_pref")==="id","fixed player requested captions; no autoplay");
 check(Math.abs((await measure())-initial)<1,"reserved player area no layout shift");
 check(await evaluate(s,`document.querySelector("#article-video-transcript")?.innerText.includes(${JSON.stringify(f.video.transcript)})`),"blocked playback keeps transcript");
 await evaluate(s,`document.querySelector('a[href="#article-video-transcript"]').focus()`);await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Enter",code:"Enter",windowsVirtualKeyCode:13,text:"\r"},s);await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Enter",code:"Enter",windowsVirtualKeyCode:13},s);await until(()=>evaluate(s,`location.hash==="#article-video-transcript"`),"keyboard transcript jump");check(true,"keyboard transcript jump works");await sleep(350);await screen(s,"video-transcript-mobile");
 check(await evaluate(s,`document.body.innerText.includes("Readable article body fixture")`),"article remains readable");
 await evaluate(s,`[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Close video player")?.click()`);
 await until(()=>evaluate(s,`!document.querySelector('iframe[title="YouTube video player"]')`),"player closed");
 holdVideo=true;
 await evaluate(s,`[...document.querySelectorAll("button")].find(b=>["Load video player (YouTube)","Retry YouTube player"].includes(b.textContent.trim())).click()`);
 await until(()=>evaluate(s,`document.body.innerText.includes("Video player could not be opened.")`),"ten-second timeout fallback",18000);
 check(await evaluate(s,`!document.querySelector('iframe[title="YouTube video player"]')&&document.querySelector("#article-video-transcript")?.innerText.includes(${JSON.stringify(f.video.transcript)})`),"timeout closes stalled iframe and retains transcript");
 holdVideo=false;
 // Return to text article and verify no video-related network activity.
 await nav(s,textPath);await until(()=>evaluate(s,`document.querySelector("h1")?.textContent.includes(${JSON.stringify(f.text.title)})`),"text article");
 check(await evaluate(s,`!document.querySelector('iframe[title="YouTube video player"]')&&!document.querySelector("#article-video-transcript")`),"ordinary text article loads no player");
 await nav(s,"/news");await until(()=>evaluate(s,`document.querySelector("h1")!==null`),"archive page");
 check(await evaluate(s,`!document.querySelector('iframe[title="YouTube video player"]')&&!document.querySelector("#article-video-transcript")`),"archive cards no video embeds or transcripts");
 check(!(await html("/news")).body.includes(f.video.transcript),"archive SSR excludes full transcript");
 console.log(`ISSUE93_BROWSER_PASS ${checks} checks`);
}finally{if(ws)ws.close();for(const p of children.reverse())try{process.kill(-p.pid,"SIGTERM");}catch{}await sleep(500);await rm(profile,{recursive:true,force:true});}
