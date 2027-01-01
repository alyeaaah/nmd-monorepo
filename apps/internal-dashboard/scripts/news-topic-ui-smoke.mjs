// Actual built CMS and disposable loopback PostgreSQL DB; synthetic identities only.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

assert.equal(process.env.NODE_ENV,"test");
assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const db=new URL(process.env.DATABASE_URL);
assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/issue89_[a-z0-9_]+$/);
const api="http://127.0.0.1:8185",cms="http://127.0.0.1:4185",site="http://127.0.0.1:5173";
const profile=await mkdtemp(join(tmpdir(),"issue89-browser-"));
const output=process.env.RUNNER_TEMP||"/tmp/issue89-evidence";
await mkdir(output,{recursive:true});
const children=[];
function run(cmd,args,env=process.env) {const p=spawn(cmd,args,{env,stdio:cmd==="pnpm"?["ignore","inherit","inherit"]:"ignore",detached:true});children.push(p);return p;}
run("pnpm",["--filter","backend-api","exec","node","--import","tsx","tests/news-topic-ui-fixture.ts"]);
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
const button=t=>`[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===${JSON.stringify(t)})`;
const enabled=(s,t)=>evaluate(s,`(()=>{const b=${button(t)};return !!b&&!b.disabled})()`);
const click=(s,t,times=1)=>evaluate(s,`(()=>{const b=${button(t)};if(!b||b.disabled)throw Error("unavailable button");for(let i=0;i<${times};i++)b.click();})()`);
async function field(s,label,value){await evaluate(s,`(()=>{const e=document.querySelector('[aria-label='+JSON.stringify(${JSON.stringify(label)})+']');if(!e)throw Error("field missing");const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,"value").set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e instanceof HTMLSelectElement?"change":"input",{bubbles:true}));})()`);}
async function key(s,key,code){await cdp("Input.dispatchKeyEvent",{type:"keyDown",key,code:key,windowsVirtualKeyCode:code,...(key==="Enter"?{text:"\r",unmodifiedText:"\r"}:{})},s);await cdp("Input.dispatchKeyEvent",{type:"keyUp",key,code:key,windowsVirtualKeyCode:code},s);}
async function screen(s,name){await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));}
try {
  await until(async()=>(await fetch(api+"/__issue89")).ok,"API");
  await until(async()=>(await fetch(cms+"/dashboard/")).ok,"CMS");
  await until(async()=>(await fetch("http://127.0.0.1:9286/json/version")).ok,"Chrome");
  const ver=await(await fetch("http://127.0.0.1:9286/json/version")).json();ws=new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.addEventListener("open",res,{once:true});ws.addEventListener("error",rej,{once:true});});
  ws.addEventListener("message",event=>{const m=JSON.parse(event.data);if(m.method==="Runtime.exceptionThrown")exceptions.push(m.params.exceptionDetails?.text);const p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}});
  const f=(await request("/__issue89")).body;
  const cWriter=await login(f.credentials[0]),cEditor=await login(f.credentials[1]);
  const writer=cWriter.join("; "),pub=cEditor.join("; ");
  const topics="/api/v1/admin/news/topics",admin="/api/v1/admin/news",publicPath="/api/v1/public/news";
  const editor=await openSession(cEditor),reporter=await openSession(cWriter);editorRef=editor;readerRef=reporter;
  const title="Topic UI story "+f.suffix,nameA="Alpha "+f.suffix,nameB="Beta "+f.suffix,slugA="alpha-"+f.suffix,slugB="beta-"+f.suffix;
  await cdp("Page.navigate",{url:cms+"/dashboard/news/create"},editor);
  await until(()=>enabled(editor,"Save As Draft"),"publisher new draft");
  await evaluate(editor,'[...document.querySelectorAll("summary")].find(el=>el.textContent==="Manage topics").click()');
  for(const [name,slug] of [[nameA,slugA],[nameB,slugB]]){
    await field(editor,"Topic name",name);await field(editor,"Stable topic slug",slug);
    await click(editor,"Create topic");
    await until(async()=>((await request(topics+"?q="+slug,"GET",undefined,pub)).body.data??[]).some(t=>t.slug===slug),"topic created");
    await until(()=>evaluate(editor,'document.querySelector(\'input[aria-label="Topic name"]\').value===""'),"manager clears");
  }
  const list=(await request(topics+"?q="+f.suffix,"GET",undefined,pub)).body.data,a=list.find(t=>t.slug===slugA),b=list.find(t=>t.slug===slugB);
  check(a&&b&&a.id!==b.id,"publisher created two topics through CMS");
  await cdp("Page.navigate",{url:cms+"/dashboard/news/create"},reporter);
  await until(()=>enabled(reporter,"Save As Draft"),"reporter form");
  check(await evaluate(reporter,'![...document.querySelectorAll("summary")].some(el=>el.textContent==="Manage topics")'),"reporter cannot manage topics");
  await field(reporter,"Title",title);await field(reporter,"Author","Synthetic author");
  await field(reporter,"Find topics",f.suffix);
  const checkbox=name=>`[...document.querySelectorAll('div[aria-label="Available topics"] label')].find(l=>l.textContent.trim()===${JSON.stringify(name)})?.querySelector("input")`;
  await until(()=>evaluate(reporter,`Boolean(${checkbox(nameA)})&&Boolean(${checkbox(nameB)})`),"both available topics");
  await evaluate(reporter,`${checkbox(nameA)}.focus()`);
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:" ",code:"Space",windowsVirtualKeyCode:32},reporter);
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:" ",code:"Space",windowsVirtualKeyCode:32},reporter);
  await until(()=>evaluate(reporter,`${checkbox(nameA)}.checked`),"keyboard selection");
  await evaluate(reporter,`${checkbox(nameB)}.click()`);
  await until(()=>has(reporter,"2 of 10 selected"),"selected two");
  check(true,"keyboard-accessible multi-select");
  await evaluate(reporter,'document.querySelector(\'legend\')?.scrollIntoView({block:"start"})');await screen(reporter,"topic-picker-mobile");
  check(await evaluate(reporter,"document.documentElement.scrollWidth<=innerWidth+2"),"mobile topic picker no overflow");
  await click(reporter,"Save As Draft");
  let saved;
  await until(async()=>{const r=await request(admin+"?q="+encodeURIComponent(title),"GET",undefined,writer);saved=r.body.data?.find(x=>x.title===title);return saved?.topicIds?.length===2;},"saved draft with two topics");
  check((await request(publicPath+"/"+saved.id)).status===404,"working draft hidden from readers");
  const data={expectedRevisionVersion:1,categoryId:f.categoryId,thumbnailUrl:"https://example.invalid/article.jpg",thumbnailAltText:"Synthetic cover",content:"<p>Public story about topics</p>"};
  assert.equal((await request(admin+"/"+saved.id,"PATCH",data,writer)).status,200);
  assert.equal((await request(admin+"/"+saved.id+"/submit","POST",{newsId:saved.id,version:2},writer)).status,200);
  assert.equal((await request(admin+"/"+saved.id+"/approve","POST",{newsId:saved.id,version:2},pub)).status,200);
  const live=(await request(publicPath+"/"+saved.id)).body.data;
  check(live.topics.length===2&&!live.topicIds,"approved tags exposed without internal IDs");
  await until(async()=>(await fetch(site+"/")).ok,"Next");
  const reader=await openSession([]);await cdp("Page.navigate",{url:site+"/news/"+live.slug},reader);
  await until(()=>evaluate(reader,'document.querySelector(\'ul[aria-label="Story topics"]\')?.children.length===2'),"reader topics");
  check(true,"reader page renders both approved tags");await screen(reader,"published-topics-mobile");
  await cdp("Page.navigate",{url:cms+"/dashboard/news/"+saved.id+"/edit"},reporter);
  await until(()=>has(reporter,"2 of 10 selected"),"existing selections retained");
  await cdp("Page.bringToFront",{},reporter);
  const removeSelector=JSON.stringify('[aria-label="Remove topic '+nameA+'"]');
  await until(()=>evaluate(reporter,`(()=>{const button=document.querySelector(${removeSelector});return !!button&&!button.disabled})()`),"topic removal available after category hydration");
  await evaluate(reporter,`(()=>{const button=document.querySelector(${removeSelector});if(!button||button.disabled)throw Error("Remove topic unavailable");button.click()})()`);
  await until(()=>has(reporter,"1 of 10 selected"),"remove one from private revision");
  await click(reporter,"Save As Draft");
  await until(async()=>(await request(admin+"/"+saved.id,"GET",undefined,writer)).body.data?.topicIds?.length===1,"updated private draft");
  check((await request(publicPath+"/"+saved.id)).body.data.topics.length===2,"old live tags unchanged while editing");
  console.log(`ISSUE89_BROWSER_PASS ${checks} checks`);
} catch(error) {
  for(const [s,name] of [[editorRef,"topic-editor-diagnostic"],[readerRef,"topic-reporter-diagnostic"]])if(s)try{console.log(name,await evaluate(s,"document.body.innerText.slice(0,3000)"));await screen(s,name);}catch{}
  console.error(error,{exceptions});throw error;
} finally { if(ws)ws.close();for(const p of children.reverse())try{process.kill(-p.pid,"SIGTERM");}catch{}await sleep(500);await rm(profile,{recursive:true,force:true});}
