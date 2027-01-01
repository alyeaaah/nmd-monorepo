// Actual built dashboard + disposable local PostgreSQL API only.
// Build with VITE_API_URL=http://127.0.0.1:8185 and public/dashboard URL http://127.0.0.1:4185.
// Run with NODE_ENV=test RBAC_TEST_DATABASE=1 DATABASE_URL=<loopback media56_gallery61_* DB>,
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
assert.match(db.pathname, /^\/media56_gallery61_[a-z0-9_]+$/);
const base = "http://127.0.0.1:4185", api = "http://127.0.0.1:8185";
const PIXEL="iVBORw0KGgoAAAANSUhEUgAAAUAAAAC0CAIAAABqhmJGAAADUUlEQVR42u3TMRGAMBQE0TigRQg2cIESnMYAJTUKaPKLcMybWQHZ/Nu2bDuAUJovAAQMQMAABAwIGICAAQgYgIABAQMQMAABAwIGIGAAAgYgYEDAAAQMQMAABAwIGEB4wP26x1iPcwrDDy7Cl+8bAjZovgIWsEHzFbAD8+UrYAfmK2ABGzRfAQvYoPkK2IH58hWwQfMVsIANmq+ABcyXr4AdmK+ABWzQfAUsYIPmK2AH5stXwA7MV8ACNmi+AhawQfMVsAPz5fuVgA2LL9+ir4ANmq+ABWzQfAXswHz5CtiB+QpYwAbNV8ACNmi+AnZgvnwFbNB8BSxgg+YrYAHz5StgB+YrYAEbNF8BC9ig+QrYgfnyFbAD8xWwgA2ar4AFbNB8BezAfPkK2KD5CljABs1XwA7Ml6+AHZivgAVs0HwFLGCD5itgB+bLV8AGzVfAAjZovgIWMF++AnZgvnwFbNB8BSxgg+YrYAfmy1fADsxXwAI2aL4CFrBB8xWwA/PlK2CD5itgARs0XwELmC/f+IANiy/foq+ADZqvgAVs0HwF7MB8+QrYgfkKWMAGzVfAAjZovgJ2YL58BWzQfAUsYIPmK2AB8+UrYAfmK2ABGzRfAQvYoPkK2IH58hWwA/MVsIANmq+ABWzQfAXswHz5Ctig+QpYwAbNV8AOzJevgB2Yr4AFbNB8BSxgg+YrYAfmy1fABs1XwAI2aL4CFjBfvgJ2YL58BWzQfAUsYIPmK2AH5stXwA7MV8ACNmi+AhawQfMVsAPz5Stgg+YrYAEbNF8BC5gv3/iADYsv36KvgA2ar4AFbNB8BezAfPkK2IH5CljABs1XwAI2aL4CdmC+fAVs0HwFLGCD5itgAfPlK2AH5itgARs0XwEL2KD5CtiB+fIVsAPzFbCADZqvgAVs0HwF7MB8+QrYoPkKWMAGzVfADsyXr4AdmK+ABWzQfAUsYIPmK2AH5stXwAbNV8ACNmi+AhYwX74CdmC+fAVs0HwFLGCD5itgB+bLV8AOzFfAAjZovgIWsEHzFbAD8+UrYIPmK2ABGzRfAQuYL9/4gAFMRMCAgAEIGICAAQEDEDAAAQMQMCBgAAIGIGBAwAAEDEDAAAQMCBiAgAEIGICAgZ/wAEc/bRBrmoFfAAAAAElFTkSuQmCC";
const profile = await mkdtemp(join(tmpdir(), "media61-chrome-"));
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


  const {credentials,categoryId}=await state();
  const auth=(await login(credentials[2])).join("; ");
  const writerAuth=(await login(credentials[3])).join("; ");
  const writer=await openSession(writerAuth.split("; "),390,844);
  const desktop=await openSession(writerAuth.split("; "),1400,950);
  const denied=await openSession(await login(credentials[1]));
  const signAsset=async(name)=>{
    const signed=await request("/api/v1/admin/media/direct-uploads","POST",{kind:"news-image",fileName:name+".png",byteSize:Buffer.from(PIXEL,"base64").length},auth);
    assert.equal(signed.status,201,JSON.stringify(signed.body));
    const {uploadUrl,fields,publicId,uploadToken}=signed.body.data;
    const form=new FormData();for(const [k,v] of Object.entries(fields))form.append(k,v);
    form.append("file",new Blob([Buffer.from(PIXEL,"base64")],{type:"image/png"}),name+".png");
    assert.equal((await fetch(uploadUrl,{method:"POST",body:form})).status,200);
    const finished=await request("/api/v1/admin/media/direct-uploads/finalize","POST",{kind:"news-image",publicId,uploadToken},auth);
    assert.equal(finished.status,201,JSON.stringify(finished.body));return finished.body.data;
  };
  const A=await signAsset("gallery-alpha"),B=await signAsset("gallery-bravo"),C=await signAsset("gallery-charlie"),D=await signAsset("gallery-delta");
  const root="/api/v1/admin/media/assets";
  assert.equal((await request(root+"/"+B.assetId,"PATCH",{credit:"Default bravo photographer"},auth)).status,200);
  const initialSigns=(await state()).signCount;
  const createDraft=async(title)=>{
    const res=await request("/api/v1/admin/news","POST",{title,author:"Fixture reporter",categoryId,thumbnailUrl:A.url,thumbnailPublicId:A.publicId,thumbnailAltText:"Cover description",content:null},writerAuth);
    assert.equal(res.status,201,JSON.stringify(res.body));return res.body.data;
  };
  const draft=await createDraft("Gallery acceptance fixture"), second=await createDraft("Second gallery fixture");
  const path="/api/v1/admin/news/"+draft.id;
  const byLabel=(label)=>`document.querySelector('[aria-label='+JSON.stringify(${JSON.stringify(label)})+']')`;
  const clickLabel=async(s,label,keyboard=false)=>{
    await evaluate(s,`(()=>{const el=${byLabel(label)};if(!el||el.disabled)throw Error("Missing or disabled: "+${JSON.stringify(label)});el.focus();if(!${keyboard})el.click()})()`);
    if(keyboard)await key(s,"Enter",13);
  };
  const rows=(s)=>evaluate(s,`Array.from(document.querySelectorAll('[data-gallery-row]')).map(row=>({id:row.dataset.galleryRow,
    alt:row.querySelector('input[aria-label$="alt text"]')?.value, caption:row.querySelector('input[aria-label$="caption"]')?.value,
    credit:row.querySelector('input[aria-label$="credit"]')?.value,url:row.querySelector('img')?.src}))`);
  const pickerVisible=(s)=>evaluate(s,'Array.from(document.querySelectorAll(".ant-modal-wrap")).some(el=>el.getBoundingClientRect().width>0&&getComputedStyle(el).display!=="none")');
  const choose=async(s,name,alt,credit,trigger="Add photo")=>{
    if(trigger==="Add photo"){
      await evaluate(s,`(${button(trigger)}).focus()`);await key(s,"Enter",13);
    }else await clickLabel(s,trigger,true);
    await until(()=>enabled(s,"Search"),"gallery media picker open");
    await field(s,"Search media",name);await click(s,"Search");
    await until(()=>enabled(s,"Select image")&&has(s,name),"matching asset");
    await click(s,"Select image");await until(()=>evaluate(s,'!!document.querySelector(\'input[aria-label="Placement alt text"]\')'),"selection");
    await field(s,"Placement alt text",alt);
    if(credit!==undefined)await field(s,"Placement credit",credit);
    await until(()=>enabled(s,"Use image"),"valid picker selection");
    await click(s,"Use image");await until(async()=>!(await pickerVisible(s)),"picker closed");
  };

  await edit(writer,draft.id);
  await clickLabel(writer,"Photo story mode");
  await until(()=>enabled(writer,"Add photo"),"photo mode enabled");
  check(await has(writer,"No photos yet"),"empty gallery state");
  await click(writer,"Save As Draft");
  await until(()=>has(writer,"Add at least one photo for a photo story."),"empty gallery validation");
  check((await request(path,"GET",undefined,auth)).body.data.revisionVersion===1,"empty photo story not saved");
  await request("/__media12","POST",{delayList:true});
  await evaluate(writer,`(${button("Add photo")}).focus()`);await key(writer,"Enter",13);
  await until(()=>has(writer,"Loading media…"),"gallery picker loading");
  check(await has(writer,"Loading media…"),"picker loading visible");
  await request("/__media12","POST",{delayList:false});
  await until(()=>enabled(writer,"Search"),"picker ready");
  await field(writer,"Search media","nothing-here-123");await click(writer,"Search");
  await until(()=>has(writer,"No matching media"),"empty picker search");
  check(await has(writer,"No matching media"),"picker empty results");
  await request("/__media12","POST",{failList:true});
  await field(writer,"Search media","gallery-alpha");await click(writer,"Search");
  await until(()=>has(writer,"Synthetic media list temporarily unavailable"),"gallery picker failed request");
  await request("/__media12","POST",{failList:false});await click(writer,"Retry");
  await until(()=>enabled(writer,"Select image")&&has(writer,"gallery-alpha"),"retry succeeds");
  check(await enabled(writer,"Select image"),"gallery picker failure recovered");
  await evaluate(writer,'document.querySelector(\'.ant-modal input[aria-label="Search media"]\').focus()');
  await key(writer,"Escape",27);await until(async()=>!(await pickerVisible(writer)),"cancel picker");
  await until(()=>evaluate(writer,'document.activeElement?.textContent.trim()==="Add photo"'),"cancel focus");
  check((await rows(writer)).length===0,"cancel leaves empty draft and restores add focus");
  await choose(writer,"gallery-alpha","First scene description","Alpha photographer");
  await until(async()=>(await rows(writer)).length===1,"first row appears");
  await click(writer,"Save As Draft");
  await until(()=>has(writer,"Complete the highlighted photo story fields before saving."),"invalid caption warning");
  check(await evaluate(writer,'document.querySelector(\'input[aria-label="Photo 1 caption"]\').getAttribute("aria-invalid")==="true"'),"caption error next to field");
  check((await request(path,"GET",undefined,auth)).body.data.revisionVersion===1,"incomplete placement remains unsaved");
  await field(writer,"Photo 1 caption","Alpha caption");
  await choose(writer,"gallery-bravo","Second scene description",undefined);
  await until(async()=>(await rows(writer)).length===2,"second row");
  await field(writer,"Photo 2 caption","Bravo caption");
  check((await rows(writer))[1].credit==="Default bravo photographer","asset default credit is editable placement value");
  await field(writer,"Photo 2 credit","Bravo placement credit");
  await choose(writer,"gallery-charlie","Third scene description","Charlie credit");
  await until(async()=>(await rows(writer)).length===3,"third row");
  await field(writer,"Photo 3 caption","Charlie caption");
  const before=await rows(writer);
  check(before.map(r=>r.url).join("|")===[A.url,B.url,C.url].join("|"),"three selected assets in initial order");
  await clickLabel(writer,"Move photo 3 up",true);
  await until(async()=>(await rows(writer))[1].url===C.url,"first keyboard move");
  check(await evaluate(writer,'document.activeElement?.getAttribute("aria-label")==="Move photo 2 up"'),"keyboard move retains same row focus");
  await key(writer,"Enter",13);await until(async()=>(await rows(writer))[0].url===C.url,"second keyboard move");
  check(await evaluate(writer,'document.activeElement?.getAttribute("aria-label")==="Move photo 1 down"'),"boundary move focus stays on moved photo");
  check(await has(writer,"Photo moved to position 1 of 3."),"accessible reorder announcement");
  check((await rows(writer))[0].id===before[2].id,"stable row key through reorder");
  await evaluate(writer,'document.querySelector(\'[aria-label="Gallery photo 1"]\').scrollIntoView({block:"center"})');await sleep(300);
  await screenshot(writer,"gallery-mobile-reordered");
  check(await evaluate(writer,"document.documentElement.scrollWidth <= innerWidth+1"),"gallery mobile fits width");
  await clickLabel(writer,"Remove photo 2",true);
  try { await until(async()=>(await rows(writer)).map(r=>r.url).join("|")===[C.url,B.url].join("|"),"remove placement and wait for stable rendered order",10000); }
  catch(error) { console.log("Remove diagnostic",await rows(writer)); await screenshot(writer,"gallery-remove-diagnostic"); throw error; }
  check((await rows(writer)).map(r=>r.url).join("|")===[C.url,B.url].join("|"),"remove leaves other order intact");
  await until(()=>evaluate(writer,'document.activeElement?.getAttribute("data-gallery-control")==="heading"'),"remove focus restored");
  check(await evaluate(writer,'document.activeElement?.getAttribute("data-gallery-control")==="heading"'),"remove focuses remaining row");
  const oldBravo=(await rows(writer))[1];
  await clickLabel(writer,"Replace photo 2",true);
  await until(()=>enabled(writer,"Search"),"replacement picker");
  await evaluate(writer,'document.querySelector(\'.ant-modal input[aria-label="Search media"]\').focus()');await key(writer,"Escape",27);
  await until(async()=>!(await pickerVisible(writer)),"replace cancelled");
  check(JSON.stringify((await rows(writer))[1])===JSON.stringify(oldBravo),"replacement cancel preserves caption/alt/credit and media");
  await choose(writer,"gallery-delta","Delta new context","Delta placement credit","Replace photo 2");
  await until(async()=>(await rows(writer))[1].url===D.url,"replacement");
  check((await rows(writer))[1].caption===""&&(await rows(writer))[1].credit==="Delta placement credit","confirmed replace clears stale caption and preserves new attribution");
  await field(writer,"Photo 2 caption","Delta caption");
  await field(writer,"Photo 1 alt text","Charlie revised alt");
  await field(writer,"Photo 1 caption","Charlie revised caption");
  await click(writer,"Save As Draft");await until(async()=>(await request(path,"GET",undefined,auth)).body.data.revisionVersion===2,"saved ordered gallery");
  const persisted=(await request(path,"GET",undefined,auth)).body.data;
  check(JSON.stringify(persisted.gallery.map(p=>[p.assetId,p.position,p.altText,p.caption,p.credit]))===JSON.stringify([[C.assetId,0,"Charlie revised alt","Charlie revised caption","Charlie credit"],[D.assetId,1,"Delta new context","Delta caption","Delta placement credit"]]),"exact ordered placement data saved");
  check(persisted.content===null,"gallery-only draft saved without article text");
  await edit(desktop,draft.id);await until(async()=>(await rows(desktop)).length===2,"reopen persisted gallery");
  check((await rows(desktop)).map(p=>p.alt).join("|")==="Charlie revised alt|Delta new context","reopen preserves order and descriptions");
  await evaluate(desktop,'document.querySelector("#news-gallery-editor").scrollIntoView({block:"start"})');await sleep(300);await screenshot(desktop,"gallery-desktop-reopened");
  await click(desktop,"Preview saved revision");
  await until(()=>has(desktop,"Photo gallery")&&has(desktop,"Charlie revised caption"),"exact saved preview");
  const preview=await evaluate(desktop,`Array.from(document.querySelectorAll('section[aria-label="Photo gallery"] figure')).map(f=>[f.querySelector("img")?.alt,f.querySelector("figcaption")?.innerText])`);
  check(JSON.stringify(preview)===JSON.stringify([["Charlie revised alt","Charlie revised caption · Charlie credit"],["Delta new context","Delta caption · Delta placement credit"]]),"preview matches exact saved order and attribution");
  await evaluate(desktop,'document.querySelector(\'section[aria-label="Photo gallery"]\').scrollIntoView({block:"start"})');await sleep(350);await screenshot(desktop,"gallery-saved-preview");
  await click(desktop,"Return to editor");await until(async()=>!(await pickerVisible(desktop)),"preview closed");
  // A concurrent saved revision must not overwrite unsaved gallery input.
  await field(desktop,"Photo 1 alt text","Unsaved conflict gallery description");
  const concurrent=await request(path,"PATCH",{expectedRevisionVersion:2,title:"Gallery fixture concurrent title"},auth);
  assert.equal(concurrent.status,200);
  await click(desktop,"Save As Draft");
  await until(()=>has(desktop,"Revision conflict or newer news data"),"gallery version conflict");
  check((await rows(desktop))[0].alt==="Unsaved conflict gallery description","stale save retains unsaved gallery");
  await click(desktop,"Copy unsaved draft");
  await until(()=>evaluate(desktop,'!!document.querySelector(\'textarea[aria-label="Copy unsaved draft text"]\')'),"gallery recovery copy");
  check(await evaluate(desktop,'JSON.parse(document.querySelector(\'textarea[aria-label="Copy unsaved draft text"]\').value).gallery[0].altText==="Unsaved conflict gallery description"'),"recovery copy includes exact unsaved placement");
  await dialogClick(desktop,"Reload latest revision",true);
  await until(async()=>(await rows(desktop))[0].alt==="Charlie revised alt"&&await title(desktop)==="Gallery fixture concurrent title","reload latest gallery");
  check((await rows(desktop)).map(r=>r.alt).join("|")==="Charlie revised alt|Delta new context","explicit reload restores latest saved gallery");
  await edit(denied,draft.id);await until(async()=>(await rows(denied)).length===2,"no media grant editor read");
  check(await has(denied,"Your role cannot select new media assets.")&&await evaluate(denied,`document.querySelector('[aria-label="Replace photo 1"]').disabled&&!${byLabel("Remove photo 1")}.disabled`),"role may edit/remove saved placement but cannot choose a new asset");
  await edit(writer,second.id);await clickLabel(writer,"Photo story mode");
  await choose(writer,"gallery-charlie","Different story description","Different story credit");
  await until(async()=>(await rows(writer)).length===1,"second story reuse");await field(writer,"Photo 1 caption","Other context");
  await click(writer,"Save As Draft");
  await until(async()=>(await request("/api/v1/admin/news/"+second.id,"GET",undefined,auth)).body.data.revisionVersion===2,"second saved");
  const secondSaved=(await request("/api/v1/admin/news/"+second.id,"GET",undefined,auth)).body.data;
  check(secondSaved.gallery[0].assetId===C.assetId&&secondSaved.gallery[0].altText==="Different story description"&&persisted.gallery[0].altText==="Charlie revised alt","reuse preserves independent stories and attribution");
  check((await state()).signCount===initialSigns&&(await state()).destroyCount===0,"gallery editing caused no sign/upload or source deletion");
  await edit(desktop,draft.id);await until(()=>enabled(desktop,"Submit for review"),"complete gallery ready for submission");
  await field(desktop,"Photo 1 caption","Unsaved cancellation caption");
  await dialogClick(desktop,"Cancel",false);
  check((await rows(desktop))[0].caption==="Unsaved cancellation caption","declined form cancellation retains gallery edits");
  await dialogClick(desktop,"Cancel",true);
  await edit(desktop,draft.id);
  check((await rows(desktop))[0].caption==="Charlie revised caption","confirmed form discard leaves saved gallery unchanged");
  await click(desktop,"Submit for review");
  await until(async()=>(await request(path,"GET",undefined,auth)).body.data.reviewState==="SUBMITTED","gallery submitted");
  check((await request("/api/v1/public/news/"+draft.id)).status===404,"human approval is still required");
  check(!exceptions.length,"no uncaught browser runtime errors");
  console.log("All CMS gallery editor browser checks passed.");
} finally {
  ws?.close();
  for(const child of [app,backend,chrome,publicApp]) if(child?.pid) try{process.kill(-child.pid,"SIGTERM");}catch{}
  await sleep(500);
  await rm(profile,{recursive:true,force:true});
}
