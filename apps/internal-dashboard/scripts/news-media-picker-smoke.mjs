// Actual built dashboard + disposable local PostgreSQL API only.
// Build with VITE_API_URL=http://127.0.0.1:8185 and public/dashboard URL http://127.0.0.1:4185.
// Run with NODE_ENV=test RBAC_TEST_DATABASE=1 DATABASE_URL=<loopback media56_* DB>,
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
assert.match(db.pathname, /^\/media56_[a-z0-9_]+$/);
const base = "http://127.0.0.1:4185", api = "http://127.0.0.1:8185";
const PIXEL="iVBORw0KGgoAAAANSUhEUgAAAUAAAAC0CAIAAABqhmJGAAADUUlEQVR42u3TMRGAMBQE0TigRQg2cIESnMYAJTUKaPKLcMybWQHZ/Nu2bDuAUJovAAQMQMAABAwIGICAAQgYgIABAQMQMAABAwIGIGAAAgYgYEDAAAQMQMAABAwIGEB4wP26x1iPcwrDDy7Cl+8bAjZovgIWsEHzFbAD8+UrYAfmK2ABGzRfAQvYoPkK2IH58hWwQfMVsIANmq+ABcyXr4AdmK+ABWzQfAUsYIPmK2AH5stXwA7MV8ACNmi+AhawQfMVsAPz5fuVgA2LL9+ir4ANmq+ABWzQfAXswHz5CtiB+QpYwAbNV8ACNmi+AnZgvnwFbNB8BSxgg+YrYAHz5StgB+YrYAEbNF8BC9ig+QrYgfnyFbAD8xWwgA2ar4AFbNB8BezAfPkK2KD5CljABs1XwA7Ml6+AHZivgAVs0HwFLGCD5itgB+bLV8AGzVfAAjZovgIWMF++AnZgvnwFbNB8BSxgg+YrYAfmy1fADsxXwAI2aL4CFrBB8xWwA/PlK2CD5itgARs0XwELmC/f+IANiy/foq+ADZqvgAVs0HwF7MB8+QrYgfkKWMAGzVfAAjZovgJ2YL58BWzQfAUsYIPmK2AB8+UrYAfmK2ABGzRfAQvYoPkK2IH58hWwA/MVsIANmq+ABWzQfAXswHz5Ctig+QpYwAbNV8AOzJevgB2Yr4AFbNB8BSxgg+YrYAfmy1fABs1XwAI2aL4CFjBfvgJ2YL58BWzQfAUsYIPmK2AH5stXwA7MV8ACNmi+AhawQfMVsAPz5Stgg+YrYAEbNF8BC5gv3/iADYsv36KvgA2ar4AFbNB8BezAfPkK2IH5CljABs1XwAI2aL4CdmC+fAVs0HwFLGCD5itgAfPlK2AH5itgARs0XwEL2KD5CtiB+fIVsAPzFbCADZqvgAVs0HwF7MB8+QrYoPkKWMAGzVfADsyXr4AdmK+ABWzQfAUsYIPmK2AH5stXwAbNV8ACNmi+AhYwX74CdmC+fAVs0HwFLGCD5itgB+bLV8AOzFfAAjZovgIWsEHzFbAD8+UrYIPmK2ABGzRfAQuYL9/4gAFMRMCAgAEIGICAAQEDEDAAAQMQMCBgAAIGIGBAwAAEDEDAAAQMCBiAgAEIGICAgZ/wAEc/bRBrmoFfAAAAAElFTkSuQmCC";
const profile = await mkdtemp(join(tmpdir(), "media56-chrome-"));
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
const button=(text)=>`[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===${JSON.stringify(text)}&&b.getBoundingClientRect().width>0&&b.getBoundingClientRect().height>0)`;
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

  const credentials=(await state()).credentials;
  const auth=(await login(credentials[2])).join("; ");
  const readAuth=(await login(credentials[3])).join("; ");
  const editor=await openSession(auth.split("; ")), reader=await openSession(readAuth.split("; "),390,844);
  const denied=await openSession(await login(credentials[1]));
  const assetOnly=await openSession(await login(credentials[4]));
  const createDraft=async(title, extra={})=>{
    const response=await request("/api/v1/admin/news","POST",{title,content:encodeURIComponent("<p>Existing article text retained</p>"),metaDescription:"Existing summary",...extra},auth);
    assert.equal(response.status,201,JSON.stringify(response.body));
    return response.body.data;
  };
  const draftA=await createDraft("Media reuse draft A"), draftB=await createDraft("Media reuse draft B");
  const signAsset=async(name)=>{
    const signed=await request("/api/v1/admin/media/direct-uploads","POST",{kind:"news-image",fileName:name+".png",byteSize:Buffer.from(PIXEL,"base64").length},auth);
    assert.equal(signed.status,201,JSON.stringify(signed.body));
    const {uploadUrl,fields,publicId,uploadToken}=signed.body.data;
    const form=new FormData();for(const [k,v] of Object.entries(fields))form.append(k,v);
    form.append("file",new Blob([Buffer.from(PIXEL,"base64")],{type:"image/png"}),name+".png");
    assert.equal((await fetch(uploadUrl,{method:"POST",body:form})).status,200);
    const finished=await request("/api/v1/admin/media/direct-uploads/finalize","POST",{kind:"news-image",publicId,uploadToken},auth);
    assert.equal(finished.status,201,JSON.stringify(finished.body));
    return finished.body.data;
  };
  const shared=await signAsset("reusable-checker");
  const unused=await signAsset("unreferenced-checker");
  for(let i=0;i<19;i++) await signAsset("pagination-"+String(i).padStart(2,"0"));
  const before=(await state()).signCount;
  const root="/api/v1/admin/media/assets";
  assert.equal((await request(root+"/"+shared.assetId,"PATCH",{credit:"Fixture photographer",rights:"Fixture editorial permission"},auth)).status,200);
  await request("/__media12","POST",{delayList:true});
  await navigate(editor,"/dashboard/media");
  await until(()=>has(editor,"Media library"),"library");
  await until(()=>has(editor,"Loading media…"),"loading state");
  check(await has(editor,"Loading media…"),"loading indication");
  await screenshot(editor,"media-loading");
  await request("/__media12","POST",{delayList:false});
  await until(()=>enabled(editor,"Next page"),"server pagination");
  check(await has(editor,"Page 1"),"first server page");
  await click(editor,"Next page");
  await until(()=>has(editor,"Page 2")&&enabled(editor,"View details"),"second page");
  check(await evaluate(editor,"document.querySelectorAll('article').length===1"),"next server cursor returns only remaining asset");
  await click(editor,"Previous page");
  await until(()=>has(editor,"Page 1")&&enabled(editor,"View details"),"previous page");
  await field(editor,"Search media","no-such-media-xyz");await click(editor,"Search");
  await until(()=>has(editor,"No matching media"),"empty search");
  check(await has(editor,"No matching media"),"empty state");
  await screenshot(editor,"media-empty");
  await request("/__media12","POST",{failList:true});
  await field(editor,"Search media","reusable-checker");await click(editor,"Search");
  await until(()=>has(editor,"Synthetic media list temporarily unavailable"),"request failure");
  check(await enabled(editor,"Retry"),"failed request retry visible");
  await screenshot(editor,"media-error");
  await request("/__media12","POST",{failList:false});await click(editor,"Retry");
  await until(()=>has(editor,"Fixture photographer")&&enabled(editor,"View details"),"recovered media results");
  check(await has(editor,"Bytes verified")&&await has(editor,"Fixture editorial permission"),"metadata and byte verification, no approval claim");
  await click(editor,"View details");
  await until(()=>has(editor,"Media details and usage")&&enabled(editor,"Edit metadata"),"details");
  await click(editor,"Edit metadata");await field(editor,"Default credit","Updated photographer");await click(editor,"Save metadata");
  await until(()=>has(editor,"Media metadata updated"),"metadata saved");
  check((await request(root+"/"+shared.assetId,"GET",undefined,auth)).body.data.credit==="Updated photographer","metadata update persisted");
  await navigate(denied,"/dashboard/media");
  await until(()=>has(denied,"Forbidden"),"denied route");
  check((await request(root,"GET",undefined,(await login(credentials[1])).join("; "))).status===403,"API also denies missing media grant");
  await navigate(assetOnly,"/dashboard/media");
  await until(()=>has(assetOnly,"Forbidden"),"asset only forbidden");
  check((await request(root,"GET",undefined,(await login(credentials[4])).join("; "))).status===403,"API also denies missing news grant");
  await edit(reader,draftA.id);
  await field(reader,"Title","Media reuse draft A retained");
  await evaluate(reader,`(${button("Choose existing cover image")}).focus()`);
  await key(reader,"Enter",13);
  await until(()=>has(reader,"Choose existing cover image")&&enabled(reader,"Search"),"cover picker");
  await sleep(300);await screenshot(reader,"media-picker-mobile");
  await evaluate(reader,'document.querySelector(\'.ant-modal input[aria-label="Search media"]\').focus()');
  await key(reader,"Escape",27);
  await until(()=>evaluate(reader,'!Array.from(document.querySelectorAll(".ant-modal-wrap")).some(el=>el.getBoundingClientRect().width>0&&getComputedStyle(el).display!=="none")'),"cancel picker");
  check((await title(reader))==="Media reuse draft A retained","Escape preserves unsaved title");
  check(await evaluate(reader,'document.activeElement?.textContent.trim()==="Choose existing cover image"'),"Escape restores trigger focus");
  await click(reader,"Choose existing cover image");
  await until(()=>enabled(reader,"Search"),"open picker again");
  await field(reader,"Search media","reusable-checker");await click(reader,"Search");
  await until(()=>has(reader,"Updated photographer")&&enabled(reader,"Select image"),"cover search");
  await click(reader,"Select image");
  await until(()=>enabled(reader,"Use image"),"placement dialog");
  await field(reader,"Placement alt text","Checker pattern for draft A");
  await field(reader,"Placement credit","Draft A photographer");
  await click(reader,"Use image");
  await until(()=>evaluate(reader,'document.querySelector(\'img[alt="News thumbnail"]\')?.src.startsWith("https://assets.fixture.invalid/")'),"cover reused");
  check((await evaluate(reader,'document.querySelector(\'input[aria-label="Cover image alt text"]\').value'))==="Checker pattern for draft A","cover alt stored in form");
  check(await evaluate(reader,'!document.querySelector("input[type=file]") || document.querySelector("input[type=file]").disabled'),"reuse works without upload grant");
  await click(reader,"Save As Draft");
  const draftPathA="/api/v1/admin/news/"+draftA.id,draftPathB="/api/v1/admin/news/"+draftB.id;
  await until(async()=>(await request(draftPathA,"GET",undefined,auth)).body.data.revisionVersion===2,"draft A saved");
  await edit(editor,draftB.id);
  await click(editor,"Choose existing cover image");
  await until(()=>enabled(editor,"Search"),"draft B picker");
  await field(editor,"Search media","reusable-checker");await click(editor,"Search");
  await until(()=>has(editor,"Updated photographer")&&enabled(editor,"Select image"),"draft B search");
  await click(editor,"Select image");await until(()=>enabled(editor,"Use image"),"draft B placement");
  await field(editor,"Placement alt text","Different checker description B");
  await click(editor,"Use image");
  await until(()=>evaluate(editor,'document.querySelector(\'input[aria-label="Cover image alt text"]\').value==="Different checker description B"'),"distinct cover description");
  await evaluate(editor,'document.querySelector(".ql-editor").focus()');
  await evaluate(editor,'document.querySelector(\'button[aria-label="Choose existing inline image"]\').click()');
  await until(()=>has(editor,"Choose existing inline image")&&enabled(editor,"Search"),"inline picker");
  await field(editor,"Search media","reusable-checker");await click(editor,"Search");
  await until(()=>has(editor,"Updated photographer")&&enabled(editor,"Select image"),"inline search");
  await click(editor,"Select image");
  await until(()=>evaluate(editor,`(()=>{const b=${button("Use image")};return !!b&&b.disabled&&!!document.querySelector('input[aria-label="Placement alt text"]')})()`),"inline alt required");
  check(!(await enabled(editor,"Use image")),"inline alt required");
  await field(editor,"Placement alt text","Inline checker description B");
  await click(editor,"Use image");
  await until(()=>evaluate(editor,'document.querySelector(".ql-editor img")?.getAttribute("alt")==="Inline checker description B"'),"inline placement description");
  await click(editor,"Save As Draft");
  await until(async()=>(await request(draftPathB,"GET",undefined,auth)).body.data.revisionVersion===2,"draft B saves");
  const A=(await request(draftPathA,"GET",undefined,auth)).body.data,B=(await request(draftPathB,"GET",undefined,auth)).body.data;
  check(A.thumbnailUrl===shared.url&&B.thumbnailUrl===shared.url&&A.thumbnailAltText==="Checker pattern for draft A"&&B.thumbnailAltText==="Different checker description B","same verified asset, different persisted cover descriptions");
  check(A.thumbnailCredit==="Draft A photographer"&&B.thumbnailCredit==="Updated photographer","credit default and placement override persisted independently");
  check(decodeURIComponent(B.content).includes('alt="Inline checker description B"')&&decodeURIComponent(B.content).includes("Existing article text retained"),"sanitized inline alt persists with original text");
  check((await state()).signCount===before,"reuse made no additional signed uploads");
  await edit(editor,draftB.id);
  await until(()=>evaluate(editor,'document.querySelector(".ql-editor img")?.getAttribute("alt")==="Inline checker description B"'),"inline alt hydrated");
  check(await has(editor,"Existing article text retained"),"rehydration preserves body");
  await screenshot(editor,"reused-draft-B");
  await evaluate(editor,'document.querySelector(".ql-editor img").scrollIntoView({block:"center"})');
  await screenshot(editor,"reused-inline-B");
  await navigate(editor,"/dashboard/media");
  await until(()=>enabled(editor,"Search"),"return library");
  await field(editor,"Search media","reusable-checker");await click(editor,"Search");
  await until(()=>has(editor,"3 linked placements")&&enabled(editor,"View details"),"usage refreshed after drafts");
  await click(editor,"View details");
  await until(()=>has(editor,"Media reuse draft A retained")&&has(editor,"Media reuse draft B")&&has(editor,"INLINE"),"exact usage list");
  check(!(await enabled(editor,"Delete media"))&&await has(editor,"Cannot delete: this image is referenced"),"referenced deletion disabled and reason visible");
  await sleep(350);await screenshot(editor,"media-usage-referenced");
  await evaluate(editor,`(${button("Delete media")}).scrollIntoView({block:"center"})`);
  await screenshot(editor,"media-delete-disabled");
  await navigate(reader,"/dashboard/media");
  await until(()=>enabled(reader,"Search"),"read-only library");
  await field(reader,"Search media","unreferenced-checker");await click(reader,"Search");
  await until(()=>enabled(reader,"View details")&&has(reader,"0 linked placements"),"readonly results");
  await click(reader,"View details");await until(()=>has(reader,"Your role cannot delete media."),"readonly detail");
  check(!(await enabled(reader,"Delete media"))&&!(await enabled(reader,"Edit metadata")),"read-only role cannot update/delete");
  // A distinct unresolved URL on the same storage host must block a zero-count asset.
  await createDraft("Unresolved fixture",{thumbnailUrl:"https://assets.fixture.invalid/not-registered",thumbnailAltText:"Legacy unresolved photo"});
  await navigate(editor,"/dashboard/media");
  await until(()=>enabled(editor,"Search"),"find unused asset");
  await field(editor,"Search media","unreferenced-checker");await click(editor,"Search");
  await until(()=>has(editor,"0 linked placements")&&enabled(editor,"View details"),"zero count");
  await click(editor,"View details");await until(()=>enabled(editor,"Delete media"),"zero count delete candidate");
  await click(editor,"Delete media");
  await until(()=>has(editor,"Delete this media asset?"),"confirmation");
  await evaluate(editor,'[...document.querySelectorAll("button")].filter(b=>b.textContent.trim()==="Delete media").at(-1).click()');
  await until(()=>has(editor,"Unresolved same-host media URLs may reference this object"),"authoritative delete conflict");
  check((await state()).destroyCount===0,"zero-count delete conflict leaves storage untouched");
  await sleep(350);await screenshot(editor,"media-delete-conflict");
  check(!exceptions.length,"no uncaught browser runtime errors");
  console.log("All CMS editorial media picker and usage browser checks passed.");
} finally {
  ws?.close();
  for(const child of [app,backend,chrome,publicApp]) if(child?.pid) try{process.kill(-child.pid,"SIGTERM");}catch{}
  await sleep(500);
  await rm(profile,{recursive:true,force:true});
}
