// Actual built dashboard + disposable local PostgreSQL API only.
// Build with VITE_API_URL=http://127.0.0.1:8185 and public/dashboard URL http://127.0.0.1:4185.
// Run with NODE_ENV=test RBAC_TEST_DATABASE=1 DATABASE_URL=<loopback media12_* DB>,
// CHROME_BIN and RUNNER_TEMP. No live credentials or provider traffic.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { openSync, closeSync } from "node:fs";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

assert.equal(process.env.NODE_ENV, "test");
assert.equal(process.env.RBAC_TEST_DATABASE, "1");
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, "127.0.0.1");
assert.match(db.pathname, /^\/media12_[a-z0-9_]+$/);
const base = "http://127.0.0.1:4185", api = "http://127.0.0.1:8185";
const PIXEL="iVBORw0KGgoAAAANSUhEUgAAAUAAAAC0CAIAAABqhmJGAAADUUlEQVR42u3TMRGAMBQE0TigRQg2cIESnMYAJTUKaPKLcMybWQHZ/Nu2bDuAUJovAAQMQMAABAwIGICAAQgYgIABAQMQMAABAwIGIGAAAgYgYEDAAAQMQMAABAwIGEB4wP26x1iPcwrDDy7Cl+8bAjZovgIWsEHzFbAD8+UrYAfmK2ABGzRfAQvYoPkK2IH58hWwQfMVsIANmq+ABcyXr4AdmK+ABWzQfAUsYIPmK2AH5stXwA7MV8ACNmi+AhawQfMVsAPz5fuVgA2LL9+ir4ANmq+ABWzQfAXswHz5CtiB+QpYwAbNV8ACNmi+AnZgvnwFbNB8BSxgg+YrYAHz5StgB+YrYAEbNF8BC9ig+QrYgfnyFbAD8xWwgA2ar4AFbNB8BezAfPkK2KD5CljABs1XwA7Ml6+AHZivgAVs0HwFLGCD5itgB+bLV8AGzVfAAjZovgIWMF++AnZgvnwFbNB8BSxgg+YrYAfmy1fADsxXwAI2aL4CFrBB8xWwA/PlK2CD5itgARs0XwELmC/f+IANiy/foq+ADZqvgAVs0HwF7MB8+QrYgfkKWMAGzVfAAjZovgJ2YL58BWzQfAUsYIPmK2AB8+UrYAfmK2ABGzRfAQvYoPkK2IH58hWwA/MVsIANmq+ABWzQfAXswHz5Ctig+QpYwAbNV8AOzJevgB2Yr4AFbNB8BSxgg+YrYAfmy1fABs1XwAI2aL4CFjBfvgJ2YL58BWzQfAUsYIPmK2AH5stXwA7MV8ACNmi+AhawQfMVsAPz5Stgg+YrYAEbNF8BC5gv3/iADYsv36KvgA2ar4AFbNB8BezAfPkK2IH5CljABs1XwAI2aL4CdmC+fAVs0HwFLGCD5itgAfPlK2AH5itgARs0XwEL2KD5CtiB+fIVsAPzFbCADZqvgAVs0HwF7MB8+QrYoPkKWMAGzVfADsyXr4AdmK+ABWzQfAUsYIPmK2AH5stXwAbNV8ACNmi+AhYwX74CdmC+fAVs0HwFLGCD5itgB+bLV8AOzFfAAjZovgIWsEHzFbAD8+UrYIPmK2ABGzRfAQuYL9/4gAFMRMCAgAEIGICAAQEDEDAAAQMQMCBgAAIGIGBAwAAEDEDAAAQMCBiAgAEIGICAgZ/wAEc/bRBrmoFfAAAAAElFTkSuQmCC";
const profile = await mkdtemp(join(tmpdir(), "media12-chrome-"));
const output = process.env.RUNNER_TEMP || "/tmp";
await mkdir(output, {recursive:true});
const app = spawn("pnpm", ["--filter","internal-dashboard","preview","--host","127.0.0.1","--port","4185"], {stdio:"ignore",detached:true});
const backend = spawn("pnpm", ["--filter","backend-api","exec","node","--import","tsx","tests/news-media-browser-fixture.ts"], {stdio:["ignore","inherit","inherit"],detached:true});
const chrome = spawn(process.env.CHROME_BIN || "/usr/bin/google-chrome-stable", [
  "--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9286",`--user-data-dir=${profile}`,"about:blank"
], {stdio:"ignore",detached:true});
let ws, seq=0, publicApp;
const pending = new Map(), dialogs = new Map(), exceptions = [], patchResponses = [], requests = [];
const check=(value,label)=>{assert.ok(value,label);console.log("PASS "+label);};
async function until(fn,label,ms=30000) {
  const end=Date.now()+ms;
  while(Date.now()<end) {try {if(await fn()) return;} catch{} await sleep(100);}
  throw Error("Timeout: "+label);
}
function cdp(method,params={},sessionId) {
  const id=++seq;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timeout"));},15000);
    pending.set(id,{resolve,reject,timer});
    ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
  });
}
async function evaluate(session,expression) {
  const result=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},session);
  if(result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
  return result.result.value;
}
async function request(path,method="GET",data,cookie) {
  const response=await fetch(api+path,{method,headers:{Origin:base,...(data?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});
  return {status:response.status,body:await response.json(),cookies:response.headers.getSetCookie()};
}
const state = async()=> (await request("/__media12")).body;
async function login(credentials) {
  const result=await request("/api/v1/auth/login","POST",credentials);
  assert.equal(result.status,200,JSON.stringify(result.body));
  const cookies=result.cookies.map(cookie=>cookie.split(";")[0]);
  assert.ok(cookies.some(cookie=>cookie.startsWith("dx_session=")));
  return cookies;
}
async function openSession(cookies,width=1400,height=950) {
  const {browserContextId}=await cdp("Target.createBrowserContext");
  const {targetId}=await cdp("Target.createTarget",{url:"about:blank",browserContextId});
  const {sessionId}=await cdp("Target.attachToTarget",{targetId,flatten:true});
  await cdp("Page.enable",{},sessionId);
  await cdp("Runtime.enable",{},sessionId);
  await cdp("Network.enable",{},sessionId);
  await cdp("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false},sessionId);
  // No outbound provider calls. Intercept clipboard in the fixture only to
  // exercise the selectable recovery fallback independently of host grants.
  await cdp("Fetch.enable",{patterns:[{urlPattern:"https://*"}]},sessionId);
  await cdp("Network.setBlockedURLs",{urls:["http://localhost:*"]},sessionId);
  await cdp("Page.addScriptToEvaluateOnNewDocument",{source:'Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async()=>{throw new Error("fixture clipboard denied")}}});'},sessionId);
  for(const cookie of cookies){
    const split=cookie.indexOf("=");
    await cdp("Network.setCookie",{name:cookie.slice(0,split),value:cookie.slice(split+1),url:base,path:"/",httpOnly:cookie.startsWith("dx_session="),sameSite:"Lax"},sessionId);
  }
  return sessionId;
}
const has=(s,value)=>evaluate(s,`document.body.innerText.includes(${JSON.stringify(value)})`);
const title=(s)=>evaluate(s,'document.querySelector(\'input[aria-label="Title"]\')?.value');
const meta=(s)=>evaluate(s,'document.querySelector(\'textarea[aria-label="Meta Description"]\')?.value');
const content=(s)=>evaluate(s,'document.querySelector(".ql-editor")?.innerText');
const button=(text)=>`[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===${JSON.stringify(text)})`;
const enabled=(s,text)=>evaluate(s,`(()=>{const b=${button(text)};return !!b&&!b.disabled})()`);
async function click(s,text,times=1) { await evaluate(s,`(()=>{const b=${button(text)};if(!b||b.disabled)throw Error("button unavailable: "+${JSON.stringify(text)});for(let i=0;i<${times};i++)b.click()})()`); }
async function field(s,label,value) {
  await evaluate(s,`(()=>{const el=document.querySelector('[aria-label='+JSON.stringify(${JSON.stringify(label)})+']');if(!el)throw Error("field missing");const setter=Object.getOwnPropertyDescriptor(el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,"value").set;setter.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event("input",{bubbles:true}));})()`);
}
async function key(s,key,virtual) {
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key,code:key,windowsVirtualKeyCode:virtual,...(key==="Enter"?{text:"\r",unmodifiedText:"\r"}:{})},s);
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key,code:key,windowsVirtualKeyCode:virtual},s);
}
async function navigate(s,path) { await cdp("Page.navigate",{url:base+path},s); }
async function edit(s,id) { await navigate(s,`/dashboard/news/${id}/edit`); try { await until(()=>enabled(s,"Save As Draft"),"editor ready"); } catch (err) {console.log("Editor diagnostic",await evaluate(s,'({url:location.href,text:document.body.innerText.slice(0,2000)})'),requests,exceptions);await screenshot(s,"editor-diagnostic");throw err;} }
async function screenshot(s,name) {await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));}
async function dialogClick(s,text,accept) {
  dialogs.set(s,accept);
  // Runtime evaluation of a click opening native confirm waits until it is dismissed.
  await click(s,text);
}
try {
  await until(async()=>(await fetch(api+"/__media12")).ok,"synthetic API");
  await until(async()=>(await fetch(base+"/dashboard/")).ok,"Vite");
  await until(async()=>(await fetch("http://127.0.0.1:9286/json/version")).ok,"Chrome");
  const version=await(await fetch("http://127.0.0.1:9286/json/version")).json();
  console.log("Browser "+version.Browser);
  ws=new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
  ws.addEventListener("message",event=>{
    const msg=JSON.parse(event.data);
    if(msg.method==="Fetch.requestPaused"){
      const url=msg.params.request.url;
      if(url.startsWith("https://assets.fixture.invalid/")) void cdp("Fetch.fulfillRequest",{requestId:msg.params.requestId,responseCode:200,responseHeaders:[{name:"Content-Type",value:"image/png"}],body:PIXEL},msg.sessionId);
      else void cdp("Fetch.failRequest",{requestId:msg.params.requestId,errorReason:"BlockedByClient"},msg.sessionId);
    }
    if(msg.method==="Page.javascriptDialogOpening"){
      const accept=dialogs.get(msg.sessionId)??false;dialogs.delete(msg.sessionId);
      void cdp("Page.handleJavaScriptDialog",{accept},msg.sessionId);
    }
    if(msg.method==="Network.responseReceived" && msg.params.response.url.startsWith(api)) requests.push({session:msg.sessionId,status:msg.params.response.status,url:msg.params.response.url});
    if(msg.method==="Network.responseReceived" && /\/api\/v1\/admin\/news\/\d+$/.test(msg.params.response.url)) patchResponses.push({session:msg.sessionId,status:msg.params.response.status});
    if(msg.method==="Runtime.exceptionThrown") exceptions.push(msg.params.exceptionDetails?.exception?.description??msg.params.exceptionDetails?.text);
    const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);if(msg.error)p.reject(Error(msg.error.message));else p.resolve(msg.result);
  });
  // Exercise the real local public-site product feature state, while running
  // the same editorial upload flow against the same API. The persisted global
  // catalog switch is still planned under #62; the current local-only flag is
  // the only supported enabled-state fixture.
  if (process.env.MEDIA12_TEST_PRODUCTS === "0" || process.env.MEDIA12_TEST_PRODUCTS === "1") {
    const show = process.env.MEDIA12_TEST_PRODUCTS === "1";
    const publicBase = "http://127.0.0.1:5173";
    await rm("apps/public-site/.next",{recursive:true,force:true});
    const env = {...process.env,NODE_ENV:"production",NEXT_PUBLIC_API_URL:api,API_UPSTREAM_URL:api,
      NEXT_PUBLIC_PUBLIC_URL:publicBase,NEXT_PUBLIC_DASHBOARD_URL:base,DASHBOARD_UPSTREAM_URL:base,
      NEXT_PUBLIC_GOOGLE_CLIENT_ID:"test-client-id.apps.googleusercontent.test",
      NEXT_PUBLIC_CAPTCHA_ENABLED:"false",NEXT_PUBLIC_CAPTCHA_SITE_KEY:"test-captcha-site-key",
      NEXT_PUBLIC_TEST_SHOW_PRODUCTS:show?"1":"0"};
    const log=openSync(join(output,"public-build.log"),"w");
    const build=spawn("pnpm",["--filter","public-site","build"],{env,stdio:["ignore",log,log]});
    const result=await new Promise((resolve,reject)=>{build.on("error",reject);build.on("exit",resolve)});
    closeSync(log);
    assert.equal(result,0,"Next production build");
    publicApp=spawn("pnpm",["--filter","public-site","start"],{env,stdio:"ignore",detached:true});
    await until(async()=>(await fetch(publicBase)).ok,"Next public site",60000);
    const productResponse=await fetch(publicBase+"/products");
    check(productResponse.status===(show?200:404),"actual local public catalog "+(show?"enabled":"disabled")+" (HTTP "+productResponse.status+")");
  }
  const credentials=(await state()).credentials;
  const auth=(await login(credentials[0])).join("; ");
  const writer=await openSession(auth.split("; ")), viewer=await openSession(await login(credentials[1]));
  const create=await request("/api/v1/admin/news","POST",{title:"Editorial media fixture",content:encodeURIComponent("<p>Existing article text retained</p>"),metaDescription:"Existing summary"},auth);
  assert.equal(create.status,201,JSON.stringify(create.body));
  const id=create.body.data.id,path="/api/v1/admin/news/"+id;
  const upload=async(s,name,oversized=false,inline=false)=>{
    await evaluate(s,`(()=>{const bytes=Uint8Array.from(atob(${JSON.stringify(PIXEL)}),c=>c.charCodeAt(0));const file=new File([${oversized?"new Uint8Array(5*1024*1024+1)":"bytes"}],${JSON.stringify(name)},{type:"image/png"});const dt=new DataTransfer();dt.items.add(file);const input=${inline?'document.querySelector(".ant-modal input[type=file]")':'document.querySelector("input[type=file]")'};if(!input||input.disabled)throw Error("upload input unavailable");input.files=dt.files;input.dispatchEvent(new Event("change",{bubbles:true}));})()`);
  };
  await edit(writer,id);await edit(viewer,id);
  check(await evaluate(viewer,`document.querySelector("input[type=file]").disabled && document.querySelector('button[aria-label="Image"]').disabled`),"news editor missing upload grant cannot open either upload control");
  check(await has(viewer,"Image uploads require editorial upload permission."),"missing grant explained");
  const before=(await state()).signCount;
  await upload(writer,"oversize.png",true);
  await until(()=>has(writer,"File exceeds 5MB limit."),"oversize error");
  check((await state()).signCount===before,"oversize rejected before signing");
  await evaluate(writer,`document.querySelector('button[aria-label="Dismiss pending upload"]').click()`);
  await until(()=>enabled(writer,"Save As Draft"),"dismiss oversized");
  await request("/__media12","POST",{corrupt:true});
  await upload(writer,"bad.png");
  await until(()=>has(writer,"Only valid PNG and JPEG images are allowed."),"stored invalid bytes error");
  check((await state()).destroyCount===1 && (await content(writer)).includes("Existing article text retained"),"invalid stored bytes cleaned and article retained");
  await request("/__media12","POST",{corrupt:false});
  await click(writer,"Retry");
  await until(()=>evaluate(writer,`document.querySelector('img[alt="News thumbnail"]')?.src.startsWith("https://assets.fixture.invalid/")`),"cover uploaded");
  const cover=await evaluate(writer,`document.querySelector('img[alt="News thumbnail"]').src`);
  check(cover.includes("bad-"),"cover URL issued only after real API finalize");
  await evaluate(writer,'document.querySelector(".ql-editor").focus()');
  await evaluate(writer,`document.querySelector('button[aria-label="Image"]').click()`);
  await until(()=>has(writer,"Insert image"),"inline uploader");
  await upload(writer,"inline.png",false,true);
  await until(()=>evaluate(writer,'document.querySelector(".ql-editor img")?.src.startsWith("https://assets.fixture.invalid/")'),"inline image finalized");
  const inline=await evaluate(writer,'document.querySelector(".ql-editor img").src');
  check(inline!==cover && inline.includes("inline-"),"separate verified inline image");
  check((await content(writer)).includes("Existing article text retained"),"inline insert preserves article text");
  await click(writer,"Save As Draft");
  await until(async()=>(await request(path,"GET",undefined,auth)).body.data.revisionVersion===2,"both images saved");
  const persisted=(await request(path,"GET",undefined,auth)).body.data;
  check(persisted.thumbnailUrl===cover && decodeURIComponent(persisted.content).includes(inline),"real database stores both secure URLs");
  await edit(writer,id);
  await until(()=>evaluate(writer,`document.querySelector(".ql-editor img")?.complete && document.querySelector(".ql-editor img")?.naturalWidth>0 && document.querySelector('img[alt="News thumbnail"]')?.naturalWidth>0`),"both images render after reload");
  check(await evaluate(writer,`document.querySelector('.ql-editor img').src===${JSON.stringify(inline)} && document.querySelector('img[alt="News thumbnail"]').src===${JSON.stringify(cover)}`),"reopen exact saved URLs");
  check((await content(writer)).includes("Existing article text retained"),"saved article text retained");
  await screenshot(writer,"news-media-reopened");
  await evaluate(writer,'document.querySelector(".ql-editor").scrollIntoView({block:"center"})');
  await screenshot(writer,"news-media-inline-reopened");
  check(!exceptions.length,"no uncaught browser runtime errors");
  console.log("All editorial media browser checks passed.");
} finally {
  ws?.close();
  for(const child of [app,backend,chrome,publicApp]) if(child?.pid) try{process.kill(-child.pid,"SIGTERM");}catch{}
  await sleep(500);
  await rm(profile,{recursive:true,force:true});
}
