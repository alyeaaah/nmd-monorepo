// Actual built dashboard + disposable local PostgreSQL API only.
// Build with VITE_API_URL=http://127.0.0.1:8185 and public/dashboard URL http://127.0.0.1:4185.
// Run with NODE_ENV=test RBAC_TEST_DATABASE=1 DATABASE_URL=<loopback issue100_* DB>,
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
assert.match(db.pathname, /^\/issue100_[a-z0-9_]+$/);
const base = "http://127.0.0.1:4185", api = "http://127.0.0.1:8185";
const profile = await mkdtemp(join(tmpdir(), "issue100-chrome-"));
const output = process.env.RUNNER_TEMP || "/tmp";
await mkdir(output, {recursive:true});
const app = spawn("pnpm", ["--filter","internal-dashboard","preview","--host","127.0.0.1","--port","4185"], {stdio:"ignore",detached:true});
const backend = spawn("pnpm", ["--filter","backend-api","exec","node","--import","tsx","tests/news-ai-draft-ui-fixture.ts"], {stdio:["ignore","inherit","inherit"],detached:true});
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
const state = async()=> (await request("/__issue100")).body;
const fault = async(failSave=false,failGet=false,slowGet=false) => request("/__issue100","POST",{failSave,failGet,slowGet});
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
  await until(async()=>(await fetch(api+"/__issue100")).ok,"synthetic API");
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

  const fixture=await state();
  const cookiesA=await login(fixture.credentials[0]), cookiesB=await login(fixture.credentials[1]), cookiesEditor=await login(fixture.credentials[2]);
  const a=await openSession(cookiesA), manual=await openSession(cookiesB), reviewer=await openSession(cookiesEditor,390,850);
  const auth=cookiesA.join("; ");
  const setMode=async(mode)=>request("/__issue100","POST",{mode});
  const checkbox=async(s,label)=>evaluate(s,`(()=>{const l=[...document.querySelectorAll('label')].find(l=>l.innerText.trim()===${JSON.stringify(label)});if(!l)throw Error("checkbox missing");l.querySelector("input").click()})()`);
  await navigate(a,"/dashboard/news/create");
  await until(()=>enabled(a,"Generate draft"),"create form");
  await field(a,"Title","Original synthetic headline");
  await click(a,"Generate draft");await until(()=>has(a,"Save a private draft first"),"explicit private save");
  check(await evaluate(a,'document.activeElement?.textContent.trim()==="Generate draft"'),"generator focuses an accessible heading on open");
  await key(a,"Tab",9);
  check(await evaluate(a,'document.activeElement?.textContent.trim()==="Close generator"'),"keyboard reaches close action");
  check((await state()).calls===0,"opening generator does not generate or save silently");
  await click(a,"Save private draft & continue");
  await until(()=>has(a,"Based on saved revision 1"),"created title-only private draft and resumed panel");
  const id=await evaluate(a,`location.pathname.split("/").at(-2)`), path="/api/v1/admin/news/"+id;
  check((await request(path,"GET",undefined,auth)).body.data.reviewState==="DRAFT","title-only draft private");
  await edit(manual,id);check(!(await has(manual,"Generate draft")),"manual-only staff cannot see AI action");
  await field(a,"AI brief","Use only the selected fixture facts.");
  await click(a,"Add reference excerpt"); await field(a,"Reference 1","Synthetic evidence excerpt");
  await click(a,"Generate suggestion");
  await until(()=>has(a,"Compare AI-generated suggestion"),"comparison");
  check(await has(a,"AI headline")&&await has(a,"Synthetic evidence excerpt"),"comparison and source evidence visible");
  check(await evaluate(a,'document.activeElement?.textContent.includes("Compare AI-generated suggestion")'),"comparison receives focus on success");
  await screenshot(a,"compare-desktop");
  await field(a,"Title","Manual unsaved headline");await field(a,"Meta Description","Manual unsaved summary");
  await checkbox(a,"Apply Body");await click(a,"Apply selected fields");
  await until(()=>has(a,"Apply selected fields to a private draft?"),"confirmation required");
  check((await request(path,"GET",undefined,auth)).body.data.revisionVersion===1,"no application before explicit confirmation");
  await click(a,"Keep current text");
  await click(a,"Apply selected fields");await click(a,"Apply to private draft");
  await until(()=>has(a,"Needs review."),"new private revision");
  check(await title(a)==="Manual unsaved headline"&&await meta(a)==="Manual unsaved summary","unrelated unsaved edits preserved");
  const applied=(await request(path,"GET",undefined,auth)).body.data;
  check(applied.revisionVersion===2&&applied.title==="Original synthetic headline"&&decodeURIComponent(applied.content).includes("50% synthetic body"),"body only saved; original title retained server-side");
  check(applied.reviewState==="DRAFT"&&applied.publicationStatus==="DRAFT","apply cannot publish or submit");
  await evaluate(a,`document.querySelector('textarea[aria-label="Meta Description"]')?.scrollIntoView({block:"center"})`);
  await screenshot(a,"partial-apply");
  await click(a,"Save As Draft");
  await until(async()=>(await request(path,"GET",undefined,auth)).body.data.revisionVersion===3,"manual follow-up saved");
  await edit(a,id);check(await title(a)==="Manual unsaved headline"&&await meta(a)==="Manual unsaved summary","manual follow-up survives fresh load");
  const revision=(await request(path,"GET",undefined,auth)).body.data;
  const updated=await request(path,"PUT",{title:revision.title,author:"Synthetic writer",categoryId:fixture.categoryId,thumbnailUrl:"https://example.test/fixture.jpg",thumbnailAltText:"Synthetic cover",content:revision.content,metaDescription:revision.metaDescription,expectedRevisionVersion:3},auth);
  assert.equal(updated.status,200,JSON.stringify(updated.body));
  await edit(a,id);await until(()=>enabled(a,"Submit for review"),"ready for review");await click(a,"Submit for review");
  await until(async()=>(await request(path,"GET",undefined,auth)).body.data.reviewState==="SUBMITTED","human submission");
  check((await request("/api/v1/public/news/"+id)).status===404,"not public before human approval");
  await edit(reviewer,id);await click(reviewer,"Preview saved revision");
  await until(()=>has(reviewer,"Private AI source context"),"reviewer source context");
  check(await has(reviewer,"Synthetic evidence excerpt")&&await has(reviewer,"Accepted in revision 2"),"reviewer sees exact accepted evidence after manual edits");
  await sleep(500); await evaluate(reviewer,`document.querySelector('[aria-label="Private AI source context"]')?.scrollIntoView({block:"center"})`);
  await screenshot(reviewer,"reviewer-source-mobile");
  const draft=await request("/api/v1/admin/news","POST",{title:"Second synthetic draft"},auth);
  assert.equal(draft.status,201);await edit(a,draft.body.data.id);await click(a,"Generate draft");
  await field(a,"AI brief","Fixture failure");
  await setMode("off");await click(a,"Generate suggestion");
  await until(()=>has(a,"AI generation is unavailable"),"off state");check(await enabled(a,"Save As Draft"),"manual editing available");await screenshot(a,"unavailable");
  await setMode("slow");await click(a,"Retry generation (new request)");await until(()=>enabled(a,"Cancel generation"),"pending");await click(a,"Cancel generation");
  await sleep(2700);check(!(await has(a,"Compare AI-generated suggestion"))&&await has(a,"late result is ignored"),"cancelled late response ignored");
  await setMode("normal");await click(a,"Generate suggestion");await until(()=>has(a,"Compare AI-generated suggestion"),"retry");
  await cdp("Emulation.setDeviceMetricsOverride",{width:390,height:850,deviceScaleFactor:1,mobile:false},a);
  check(await evaluate(a,"document.documentElement.scrollWidth<=window.innerWidth+1"),"narrow layout without horizontal page overflow");
  await evaluate(a,`document.querySelector('[aria-label="Compare private suggestion"]')?.scrollIntoView({block:"start"})`);await screenshot(a,"compare-mobile");await click(a,"Discard suggestion");await until(()=>has(a,"Suggestion discarded."),"discard");check(!(await has(a,"Compare AI-generated suggestion")),"discard clears comparison");
  // Stale result: a different authorized staff user saves the same story.
  await field(a,"AI brief","Stale fixture");
  await click(a,"Generate suggestion");await until(()=>has(a,"Compare AI-generated suggestion"),"stale candidate ready");
  const staleId=draft.body.data.id, stalePath="/api/v1/admin/news/"+staleId;
  await field(a,"Title","Unsaved stale editor title");
  const otherSave=await request(stalePath,"PUT",{title:"Newer staff revision",expectedRevisionVersion:1},cookiesB.join("; "));
  assert.equal(otherSave.status,200,JSON.stringify(otherSave.body));
  await checkbox(a,"Apply Body");await click(a,"Apply selected fields");await click(a,"Apply to private draft");
  await until(()=>has(a,"Revision conflict or newer news data"),"stale apply recovery");
  check(await title(a)==="Unsaved stale editor title","stale apply preserves unsaved local text");
  check((await request(stalePath,"GET",undefined,auth)).body.data.title==="Newer staff revision","stale response never overwrites new saved version");
  check(!exceptions.length,"no browser runtime errors");
  console.log("All AI draft UI checks passed.");
} finally {
  ws?.close();
  for(const child of [app,backend,chrome]) if(child.pid) try{process.kill(-child.pid,"SIGTERM");}catch{}
  await sleep(500);
  await rm(profile,{recursive:true,force:true});
}
