// Real CMS and public production builds with a disposable loopback PostgreSQL DB.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

assert.equal(process.env.NODE_ENV,"test");
assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const db=new URL(process.env.DATABASE_URL);
assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/issue78_[a-z0-9_]+$/);
const api="http://127.0.0.1:8185",cms="http://127.0.0.1:4185",site="http://127.0.0.1:5173";
const profile=await mkdtemp(join(tmpdir(),"issue81-browser-"));
const output=process.env.RUNNER_TEMP||"/tmp/issue81-evidence";
await mkdir(output,{recursive:true});
const children=[];
function run(cmd,args,env=process.env) {const p=spawn(cmd,args,{env,stdio:"ignore",detached:true});children.push(p);return p;}
run("pnpm",["--filter","backend-api","exec","node","--import","tsx","tests/news-breaking-ui-fixture.ts"]);
run("pnpm",["--filter","internal-dashboard","preview","--host","127.0.0.1","--port","4185"]);
run("pnpm",["--filter","public-site","exec","next","start","-H","127.0.0.1","-p","5173"],{...process.env,NODE_ENV:"production"});
run(process.env.CHROME_BIN||"/usr/bin/google-chrome-stable",["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9286",`--user-data-dir=${profile}`,"about:blank"]);
let ws,seq=0,checks=0,editorRef,readerRef;
const pending=new Map(),requests=[],responses=[],exceptions=[];
function check(value,label){assert.ok(value,label);checks++;console.log("PASS "+label);}
async function until(fn,label,max=30000){const end=Date.now()+max;while(Date.now()<end){try{if(await fn())return;}catch{}await sleep(100);}throw Error("Timeout "+label);}
function cdp(method,params={},sessionId){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timeout"));},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});}
async function evaluate(session,expression){const res=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},session);if(res.exceptionDetails)throw Error(res.exceptionDetails.exception?.description||res.exceptionDetails.text);return res.result.value;}
async function request(path,method="GET",data,cookie){const r=await fetch(api+path,{method,headers:{Origin:cms,...(data?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});return {status:r.status,body:await r.json(),cookies:r.headers.getSetCookie()};}
async function login(creds){const r=await request("/api/v1/auth/login","POST",creds);assert.equal(r.status,200,JSON.stringify(r.body));return r.cookies.map(c=>c.split(";")[0]);}
async function openSession(cookies,width=390,height=844){const {browserContextId}=await cdp("Target.createBrowserContext");const {targetId}=await cdp("Target.createTarget",{url:"about:blank",browserContextId});const {sessionId}=await cdp("Target.attachToTarget",{targetId,flatten:true});await cdp("Page.enable",{},sessionId);await cdp("Runtime.enable",{},sessionId);await cdp("Network.enable",{},sessionId);await cdp("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false},sessionId);await cdp("Network.setBlockedURLs",{urls:["https://*","http://localhost:*"]},sessionId);for(const c of cookies){const split=c.indexOf("=");await cdp("Network.setCookie",{name:c.slice(0,split),value:c.slice(split+1),url:cms,path:"/",httpOnly:c.startsWith("dx_session="),sameSite:"Lax"},sessionId);}return sessionId;}
const has=(s,v)=>evaluate(s,`Boolean(document.body?.innerText.includes(${JSON.stringify(v)}))`);
const readerHas=(s,v)=>evaluate(s,`Boolean(document.querySelector('aside[aria-label="Breaking news"]')?.textContent.includes(${JSON.stringify(v)}))`);
const button=t=>`[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===${JSON.stringify(t)})`;
const enabled=(s,t)=>evaluate(s,`(()=>{const b=${button(t)};return !!b&&!b.disabled})()`);
const click=(s,t,times=1)=>evaluate(s,`(()=>{const b=${button(t)};if(!b||b.disabled)throw Error("unavailable button");for(let i=0;i<${times};i++)b.click();})()`);
async function field(s,label,value){await evaluate(s,`(()=>{const e=document.querySelector('[aria-label='+JSON.stringify(${JSON.stringify(label)})+']');if(!e)throw Error("field missing");const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,"value").set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e instanceof HTMLSelectElement?"change":"input",{bubbles:true}));})()`);}
async function key(s,key,code){await cdp("Input.dispatchKeyEvent",{type:"keyDown",key,code:key,windowsVirtualKeyCode:code,...(key==="Enter"?{text:"\r",unmodifiedText:"\r"}:{})},s);await cdp("Input.dispatchKeyEvent",{type:"keyUp",key,code:key,windowsVirtualKeyCode:code},s);}
async function screen(s,name){await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));}
try {
  await until(async()=>(await fetch(api+"/__issue81")).ok,"API");
  await until(async()=>(await fetch(cms+"/dashboard/")).ok,"CMS");
  await until(async()=>(await fetch(site+"/")).ok,"public site");
  await until(async()=>(await fetch("http://127.0.0.1:9286/json/version")).ok,"Chrome");
  const version=await(await fetch("http://127.0.0.1:9286/json/version")).json();
  ws=new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.addEventListener("open",res,{once:true});ws.addEventListener("error",rej,{once:true});});
  ws.addEventListener("message",event=>{const msg=JSON.parse(event.data);if(msg.method==="Network.requestWillBeSent"&&msg.params.request.url.startsWith(api))requests.push({s:msg.sessionId,url:msg.params.request.url,method:msg.params.request.method});if(msg.method==="Network.responseReceived"&&msg.params.response.url.includes("/news/breaking"))responses.push({s:msg.sessionId,url:msg.params.response.url,status:msg.params.response.status});if(msg.method==="Runtime.exceptionThrown")exceptions.push(msg.params.exceptionDetails?.text);const p=pending.get(msg.id);if(p){pending.delete(msg.id);clearTimeout(p.timer);msg.error?p.reject(Error(msg.error.message)):p.resolve(msg.result);}});
  const f=(await request("/__issue81")).body;
  const cWriter=await login(f.credentials[0]),cPublisher=await login(f.credentials[1]);
  const writer=cWriter.join("; "),pub=cPublisher.join("; ");
  const admin="/api/v1/admin/news",breaking=admin+"/breaking",publicPath="/api/v1/public/news/breaking";
  const create=async(title,live)=>{const r=await request(admin,"POST",{title,author:"Synthetic reporter",categoryId:f.categoryId,thumbnailUrl:"https://example.invalid/news.jpg",thumbnailAltText:"Synthetic photo",content:"<p>Approved synthetic body</p>"} ,writer);assert.equal(r.status,201,JSON.stringify(r.body));const id=String(r.body.data.id);if(live){assert.equal((await request(admin+"/"+id+"/submit","POST",{newsId:id,version:1},writer)).status,200);assert.equal((await request(admin+"/"+id+"/approve","POST",{newsId:id,version:1},pub)).status,200);}return id;};
  const firstTitle="Breaking first "+f.suffix,secondTitle="Breaking second "+f.suffix;
  const first=await create(firstTitle,true),second=await create(secondTitle,true),draft=await create("Private draft "+f.suffix,false);
  const editor=await openSession(cPublisher),reporter=await openSession(cWriter),reader=await openSession([]);editorRef=editor;readerRef=reader;
  const previous=(await request(breaking,"GET",undefined,pub)).body.data;
  if(previous.placement)assert.equal((await request(breaking+"/clear","POST",{expectedVersion:previous.version},pub)).status,200);
  await cdp("Page.navigate",{url:cms+"/dashboard/"},editor);
  await until(()=>has(editor,"Breaking news"),"publisher panel");
  await until(()=>evaluate(editor,`!!document.querySelector('select[aria-label="Breaking story"] option[value="${first}"]')`),"published candidate");
  check(await evaluate(editor,`!document.querySelector('select[aria-label="Breaking story"] option[value="${draft}"]')`),"draft excluded from picker");
  await cdp("Page.navigate",{url:cms+"/dashboard/"},reporter);
  await until(()=>has(reporter,"Monitor newsroom workload"),"reporter dashboard");
  check(!(await evaluate(reporter,'document.querySelector("#breaking-placement-title")!==null')),"reporter has no breaking editor");
  await cdp("Page.navigate",{url:site+"/"},reader);await until(()=>has(reader,"News and insights"),"reader homepage");
  const now=Date.now(),local=ms=>new Date(ms).toISOString().slice(0,16);
  const setForm=async(id,label)=>{await field(editor,"Breaking story",id);await field(editor,"Alert label",label);await field(editor,"Breaking time zone","UTC");await field(editor,"Breaking start (local)",local(now-60000));await field(editor,"Breaking expiry (local)",local(now+180000));};
  await setForm(first,"Alert one");
  await until(()=>enabled(editor,"Set breaking alert"),"active form");
  check(await has(editor,"Alert one: "+firstTitle),"preview references exact story");
  await click(editor,"Set breaking alert");
  await until(()=>has(editor,"Set breaking news?"),"set confirmation");
  await until(()=>evaluate(editor,'Array.from(document.querySelectorAll("[role=alertdialog] button")).some(b=>b.textContent.trim()==="Set alert" && b.offsetWidth>0 && !b.disabled)'),"confirm modal visible");
  await sleep(400);
  await screen(editor,"breaking-confirm-mobile");
  await click(editor,"Set alert",2);
  await until(()=>has(editor,"Breaking alert saved"),"save feedback");
  check(requests.filter(r=>r.s===editor&&r.url.endsWith(breaking)&&r.method==="PUT").length===1,"double confirmation sends one set request");
  const liveOne=await request(publicPath); check(liveOne.status===200&&liveOne.body.data?.label==="Alert one","actual public API reports active placement");
  await cdp("Page.bringToFront",{},reader);
  await until(()=>readerHas(reader,"Alert one"),"reader alert appears",25000);
  check(await evaluate(reader,'document.querySelectorAll(\'aside[aria-label="Breaking news"] a\').length===1'),"one accessible public story link");
  check(await evaluate(reader,'document.querySelector(\'aside[aria-label="Breaking news"] a\').getAttribute("href").startsWith("/news/")'),"canonical local link");
  check(await evaluate(reader,"document.documentElement.scrollWidth<=innerWidth"),"reader mobile no horizontal overflow");
  await screen(reader,"breaking-reader-mobile");
  await cdp("Page.bringToFront",{},editor);
  await setForm(second,"Alert two");
  await until(()=>enabled(editor,"Replace breaking alert"),"replace enabled");
  await click(editor,"Replace breaking alert");await until(()=>has(editor,"Replace breaking news?"),"replace confirm");
  await click(editor,"Replace alert");await until(()=>has(editor,"Breaking alert saved"),"replace feedback");
  await cdp("Page.bringToFront",{},reader);
  await until(()=>readerHas(reader,"Alert two"),"reader receives replacement",25000);
  check(!(await readerHas(reader,"Alert one")),"old alert disappears");
  await cdp("Page.bringToFront",{},editor);
  await click(editor,"Clear breaking alert");await until(()=>has(editor,"Clear breaking news?"),"clear confirmation");
  await click(editor,"Clear alert");await until(()=>has(editor,"Breaking alert cleared"),"clear response");
  await cdp("Page.bringToFront",{},reader);
  await until(()=>evaluate(reader,'!document.querySelector(\'aside[aria-label="Breaking news"]\')'),"cleared on reader",25000);
  check(true,"set replace and clear through real browser and API");
  const state=async()=> (await request(breaking,"GET",undefined,pub)).body.data;
  const instant=Date.now();
  const put=await request(breaking,"PUT",{newsId:second,label:"Opening tab expiry",startsAt:new Date(instant-1000).toISOString(),expiresAt:new Date(instant+8500).toISOString(),expectedVersion:(await state()).version},pub);
  check(put.status===200,"short live alert set through API");
  await cdp("Page.reload",{},reader);
  await until(()=>readerHas(reader,"Opening tab expiry"),"reader sees short alert",8000);
  await evaluate(reader,'document.querySelector(\'aside[aria-label="Breaking news"] a\').focus()');
  await until(()=>evaluate(reader,'!document.querySelector(\'aside[aria-label="Breaking news"]\')'),"expiry without page reload",15000);
  check(await evaluate(reader,'document.activeElement.id==="main-content"'),"focused expired link moves to main");
  const fresh=Date.now();
  check((await request(breaking,"PUT",{newsId:second,label:"Withdraw me",startsAt:new Date(fresh-1000).toISOString(),expiresAt:new Date(fresh+120000).toISOString(),expectedVersion:(await state()).version},pub)).status===200,"live placement before withdrawal");
  await cdp("Page.reload",{},reader);
  await until(()=>readerHas(reader,"Withdraw me"),"reader sees current live article");
  check((await request(admin+"/"+second+"/withdraw","POST",{newsId:second,expectedRevisionVersion:1,expectedLiveRevisionVersion:1},pub)).status===200,"withdraw approved article");
  await until(()=>evaluate(reader,'!document.querySelector(\'aside[aria-label="Breaking news"]\')'),"withdrawal cleared",25000);
  check((await request(publicPath)).body.data===null,"withdrawal read is empty");
  await request("/__issue81/revoke","POST",{});
  const denied=await request(breaking,"PUT",{newsId:first,label:"Denied",startsAt:new Date().toISOString(),expiresAt:new Date(Date.now()+60000).toISOString(),expectedVersion:0},pub);
  check(denied.status===403,"revoked publisher denied direct mutation");
  await cdp("Page.reload",{},editor);
  await until(()=>has(editor,"Monitor newsroom workload"),"refresh after revoke");
  check(await evaluate(editor,'!document.querySelector("#breaking-placement-title")'),"revoked editor panel hidden");
  console.log(`ISSUE81_BROWSER_PASS ${checks} checks`);
} catch (error) { if(readerRef)try{console.log("Reader diagnostic",await evaluate(readerRef,'({visible:document.visibilityState,url:location.href,text:document.body.innerText.slice(0,1500)})'),requests.filter(r=>r.s===readerRef),responses);await screen(readerRef,"breaking-reader-diagnostic");}catch{}if(editorRef)try{console.log("CMS diagnostic",await evaluate(editorRef,"document.body.innerText.slice(0,4500)"),requests.filter(r=>r.s===editorRef&&r.url.includes("breaking")));await screen(editorRef,"breaking-diagnostic");}catch{}console.error(error, {exceptions});throw error; }
finally { if(ws)ws.close();for(const p of children.reverse())try{process.kill(-p.pid,"SIGTERM");}catch{}await sleep(500);await rm(profile,{recursive:true,force:true}); }
