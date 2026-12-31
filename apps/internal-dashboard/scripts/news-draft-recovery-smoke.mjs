// Actual built dashboard + disposable local PostgreSQL API only.
// Build with VITE_API_URL=http://127.0.0.1:8185 and public/dashboard URL http://127.0.0.1:4185.
// Run with NODE_ENV=test RBAC_TEST_DATABASE=1 DATABASE_URL=<loopback draft16_* DB>,
// CHROME_BIN and RUNNER_TEMP. No live credentials or provider traffic.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

assert.equal(process.env.NODE_ENV, "test");
assert.equal(process.env.RBAC_TEST_DATABASE, "1");
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, "127.0.0.1");
assert.match(db.pathname, /^\/draft16_[a-z0-9_]+$/);
const base = "http://127.0.0.1:4185", api = "http://127.0.0.1:8185";
const profile = await mkdtemp(join(tmpdir(), "draft16-chrome-"));
const output = process.env.RUNNER_TEMP || "/tmp";
await mkdir(output, {recursive:true});
const app = spawn("pnpm", ["--filter","internal-dashboard","preview","--host","127.0.0.1","--port","4185"], {stdio:"ignore",detached:true});
const backend = spawn("pnpm", ["--filter","backend-api","exec","node","--import","tsx","tests/news-draft-recovery-fixture.ts"], {stdio:["ignore","inherit","inherit"],detached:true});
const chrome = spawn(process.env.CHROME_BIN || "/usr/bin/google-chrome-stable", [
  "--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9286",`--user-data-dir=${profile}`,"about:blank"
], {stdio:"ignore",detached:true});
let ws, seq=0;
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
const state = async()=> (await request("/__draft16")).body;
const fault = async(failSave=false,failGet=false,slowGet=false) => request("/__draft16","POST",{failSave,failGet,slowGet});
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
  await cdp("Network.setBlockedURLs",{urls:["https://*","http://localhost:*"]},sessionId);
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
  await until(async()=>(await fetch(api+"/__draft16")).ok,"synthetic API");
  await until(async()=>(await fetch(base+"/dashboard/")).ok,"Vite");
  await until(async()=>(await fetch("http://127.0.0.1:9286/json/version")).ok,"Chrome");
  const version=await(await fetch("http://127.0.0.1:9286/json/version")).json();
  console.log("Browser "+version.Browser);
  ws=new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
  ws.addEventListener("message",event=>{
    const msg=JSON.parse(event.data);
    if(msg.method==="Page.javascriptDialogOpening"){
      const accept=dialogs.get(msg.sessionId)??false;dialogs.delete(msg.sessionId);
      void cdp("Page.handleJavaScriptDialog",{accept},msg.sessionId);
    }
    if(msg.method==="Network.responseReceived" && msg.params.response.url.startsWith(api)) requests.push({session:msg.sessionId,status:msg.params.response.status,url:msg.params.response.url});
    if(msg.method==="Network.responseReceived" && /\/api\/v1\/admin\/news\/\d+$/.test(msg.params.response.url)) patchResponses.push({session:msg.sessionId,status:msg.params.response.status});
    if(msg.method==="Runtime.exceptionThrown") exceptions.push(msg.params.exceptionDetails?.exception?.description??msg.params.exceptionDetails?.text);
    const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);if(msg.error)p.reject(Error(msg.error.message));else p.resolve(msg.result);
  });
  const credentials=(await state()).credentials;
  const cookiesA=await login(credentials[0]), cookiesB=await login(credentials[1]);
  check(cookiesA[0]!==cookiesB[0],"two distinct real staff sessions");
  const a=await openSession(cookiesA), b=await openSession(cookiesB);
  const auth=cookiesA.join("; ");
  const create=await request("/api/v1/admin/news","POST",{title:"Synthetic 50% story",content:encodeURIComponent("<p>50% initial draft</p>"),metaDescription:"Initial metadata"},auth);
  assert.equal(create.status,201,JSON.stringify(create.body));
  const id=create.body.data.id, path="/api/v1/admin/news/"+id;
  await edit(a,id); await edit(b,id);
  check((await content(a)).includes("50% initial draft")&&(await content(b)).includes("50% initial draft"),"both real browser sessions load 50% draft");
  for(let i=0;i<2;i++){await edit(b,id);check((await content(b)).includes("50% initial draft"),"repeated open retains literal percent "+(i+1));}
  // B remains independently authenticated and edits revision 1.
  await field(a,"Title","Older unsaved revision"); await field(a,"Meta Description","Older unsaved metadata");
  await evaluate(a,'document.querySelector(".ql-editor").focus()');
  await cdp("Input.insertText",{text:" unsaved 50% reporter text"},a);
  await until(async()=> (await content(a)).includes("unsaved 50% reporter text"),"older text entered");
  await field(b,"Title","Newer saved revision");
  await field(b,"Meta Description","Latest metadata");
  const before=(await state()).saves;
  await click(b,"Save As Draft",2);
  await until(async()=> (await request(path,"GET",undefined,auth)).body.data.revisionVersion===2,"revision 2 committed");
  check((await state()).saves===before+1,"double-click sends exactly one actual save request");
  // Avoid activation/refocus of A until stale save; the two contexts have
  // independent cookies and cached versions.
  check(await title(a)==="Older unsaved revision","older tab retains its unsaved title before save");
  await click(a,"Save As Draft");
  await until(()=>has(a,"Revision conflict or newer news data"),"conflict recovery shown");
  check((await state()).saves===before+2 && patchResponses.some(r=>r.session===a&&r.status===409),"older browser submitted stale revision and received actual HTTP 409");
  const stored=await request(path,"GET",undefined,auth);
  check(stored.body.data.title==="Newer saved revision"&&stored.body.data.revisionVersion===2,"stale save rejected; persisted revision unchanged");
  check(await title(a)==="Older unsaved revision"&&await meta(a)==="Older unsaved metadata"&&(await content(a)).includes("unsaved 50% reporter text"),"409 retains unsaved title, meta and rich text");
  check(!(await enabled(a,"Save As Draft")),"stale save blocked until deliberate reload");
  // Pointer-free activation of recovery, clipboard fallback.
  await cdp("Page.bringToFront",{},a);
  await evaluate(a,`(${button("Copy unsaved draft")}).focus()`);
  check(await evaluate(a,'document.activeElement?.textContent.trim()==="Copy unsaved draft"'),"copy action is keyboard focusable");
  await key(a,"Enter",13);
  await until(()=>has(a,"Clipboard unavailable"),"copy recovery fallback");
  const copy=JSON.parse(await evaluate(a,'document.querySelector(\'textarea[aria-label="Copy unsaved draft text"]\').value'));
  check(copy.title==="Older unsaved revision"&&copy.metaDescription==="Older unsaved metadata"&&copy.content?.replace(/&nbsp;|\u00a0/g," ").includes("unsaved 50% reporter text"),"copy contains all unsaved fields");
  await cdp("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false},a);
  await evaluate(a,`document.querySelector('textarea[aria-label="Copy unsaved draft text"]').scrollIntoView({block:"center"})`);
  check(await evaluate(a,`(()=>{const b=[...document.querySelectorAll("button")].filter(e=>["Copy unsaved draft","Reload latest revision"].includes(e.textContent.trim()));return b.length===2&&b.every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=window.innerWidth})})()`),"390px recovery controls fit viewport");
  await screenshot(a,"conflict-mobile");
  await dialogClick(a,"Reload latest revision",false);
  check(await title(a)==="Older unsaved revision","cancel reload retains unsaved input");
  await fault(false,true);
  await dialogClick(a,"Reload latest revision",true);
  await until(()=>has(a,"Could not load the latest revision"),"reload failure");
  check(await title(a)==="Older unsaved revision"&&(await content(a)).includes("unsaved 50% reporter text"),"failed detail reload does not unmount or erase form");
  await fault();
  await dialogClick(a,"Reload latest revision",true);
  await until(async()=>await title(a)==="Newer saved revision"&&await enabled(a,"Save As Draft"),"explicit recovery reload");
  check(await meta(a)==="Latest metadata","reload replaces values only after confirmed successful fetch");
  await cdp("Emulation.setDeviceMetricsOverride",{width:1400,height:950,deviceScaleFactor:1,mobile:false},a);
  await field(a,"Title","Retry after network");
  await field(a,"Meta Description","Preserved retry metadata");
  await fault(true,false);
  await click(a,"Save As Draft");
  await until(()=>has(a,"Synthetic save failure"),"save failure");
  check(await title(a)==="Retry after network"&&await meta(a)==="Preserved retry metadata"&&await enabled(a,"Save As Draft"),"network/service failure retains fields and resets save");
  await fault();
  await cdp("Network.setBlockedURLs",{urls:["https://*","http://localhost:*",api+path]},a);
  await click(a,"Save As Draft");
  await until(()=>has(a,"The network request failed."),"actual browser network failure");
  check(await title(a)==="Retry after network"&&await meta(a)==="Preserved retry metadata"&&await enabled(a,"Save As Draft"),"blocked network request retains form and re-enables save");
  await cdp("Network.setBlockedURLs",{urls:["https://*","http://localhost:*"]},a);
  await click(a,"Save As Draft");
  await until(async()=>(await request(path,"GET",undefined,auth)).body.data.revisionVersion===3,"retry succeeds");
  // Title-only draft and publication validation.
  const incomplete=await request("/api/v1/admin/news","POST",{title:"Title-only synthetic draft"},auth);
  assert.equal(incomplete.status,201);
  const emptyId=incomplete.body.data.id;
  await fault(false,false,true);
  await navigate(a,`/dashboard/news/${emptyId}/edit`);
  await until(()=>evaluate(a,'!!document.querySelector(".route-loader .ant-spin")'),"detail loading indicator");
  check(await evaluate(a,`!document.querySelector('input[aria-label="Title"]')`),"detail loading state does not show stale form");
  await until(()=>enabled(a,"Save As Draft"),"title-only editor ready");
  await fault();
  const calls=(await state()).reviews;
  await click(a,"Submit for review");
  await until(()=>has(a,"Complete the highlighted publication fields"),"publication validation alert");
  for(const message of ["Select an active category","Author is required","An HTTPS cover image","Cover image alt text is required","Meaningful text or a complete photo gallery"]) check(await has(a,message),"inline publication requirement: "+message);
  check((await state()).reviews===calls,"incomplete submission never calls review endpoint");
  check(await enabled(a,"Save As Draft"),"title-only incomplete article can still save as draft");
  check(await evaluate(a,`(()=>{const e=document.querySelector('input[aria-label="Author"]');return e.getAttribute("aria-invalid")==="true"&&!!document.getElementById(e.getAttribute("aria-describedby"))})()`),"inline field error linked to its accessible control");
  await until(()=>evaluate(a,`(()=>{const e=document.getElementById("news-author-error");return e&&e.getBoundingClientRect().height>0&&getComputedStyle(e).visibility==="visible"})()`),"inline error rendered");
  await sleep(400); // allow Ant Design's field-help animation to finish for screenshot
  await evaluate(a,`document.querySelector('input[aria-label="Author"]').scrollIntoView({block:"center"})`);
  await screenshot(a,"publication-fields-desktop");
  await field(a,"Title","");
  const beforeValidation=(await state()).saves;
  await click(a,"Save As Draft");
  await until(()=>has(a,"Title is required."),"draft validation");
  check((await state()).saves===beforeValidation&&await enabled(a,"Save As Draft"),"validation blocks request and resets save");
  await field(a,"Title","Upload error preserved");
  await field(a,"Meta Description","Upload metadata retained");
  // Select a real synthetic PNG file through the uploader; the fixture
  // deliberately returns 503 before any remote signing/upload.
  await evaluate(a,`(()=>{const f=new File([new Uint8Array([137,80,78,71,13,10,26,10])],"fixture.png",{type:"image/png"});const dt=new DataTransfer();dt.items.add(f);const input=document.querySelector('input[type="file"]');input.files=dt.files;input.dispatchEvent(new Event("change",{bubbles:true}));})()`);
  await until(()=>has(a,"Image upload failed."),"synthetic upload failure");
  check((await state()).uploadAttempts>0&&await title(a)==="Upload error preserved"&&await meta(a)==="Upload metadata retained","failed upload preserves draft; no real provider");
  await evaluate(a,'document.querySelector(\'button[aria-label="Dismiss pending upload"]\').click()');
  await until(()=>enabled(a,"Save As Draft"),"dismiss failed upload");
  await click(a,"Save As Draft");
  await until(async()=>(await request("/api/v1/admin/news/"+emptyId,"GET",undefined,auth)).body.data.title==="Upload error preserved","draft after upload failure saved");
  await navigate(a,"/dashboard/news/9223372036854775807/edit");
  await until(()=>has(a,"News not found"),"empty/not found route");
  check(await has(a,"Back to News"),"not-found state provides return action");
  check(!exceptions.length,"no uncaught browser runtime errors during recovery");
  console.log("All draft recovery browser checks passed.");
} finally {
  ws?.close();
  for(const child of [app,backend,chrome]) if(child.pid) try{process.kill(-child.pid,"SIGTERM");}catch{}
  await sleep(500);
  await rm(profile,{recursive:true,force:true});
}
