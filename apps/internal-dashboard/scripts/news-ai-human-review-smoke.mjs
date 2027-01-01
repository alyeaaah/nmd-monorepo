// Actual built dashboard + disposable local PostgreSQL API only.
// Build with VITE_API_URL=http://127.0.0.1:8185 and public/dashboard URL http://127.0.0.1:4185.
// Run with NODE_ENV=test RBAC_TEST_DATABASE=1 DATABASE_URL=<loopback issue101_* DB>,
// CHROME_BIN and RUNNER_TEMP. No live credentials or provider traffic.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

assert.equal(process.env.NODE_ENV, "test");
assert.equal(process.env.RBAC_TEST_DATABASE, "1");
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, "127.0.0.1");
assert.match(db.pathname, /^\/issue101_[a-z0-9_]+$/);
const base = "http://127.0.0.1:4185", api = "http://127.0.0.1:8185";
const profile = await mkdtemp(join(tmpdir(), "issue101-chrome-"));
const output = process.env.RUNNER_TEMP || "/tmp";
await mkdir(output, {recursive:true});
const app = spawn("pnpm", ["--filter","internal-dashboard","preview","--host","127.0.0.1","--port","4185"], {stdio:"ignore",detached:true});
const publicApp = spawn("pnpm",["--filter","public-site","exec","next","start","-H","127.0.0.1","-p","4186"],{stdio:"ignore",detached:true});
const backend = spawn("pnpm", ["--filter","backend-api","exec","node","--import","tsx","tests/news-ai-human-review-fixture.ts"], {stdio:["ignore","inherit","inherit"],detached:true});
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
const state = async()=> (await request("/__issue101")).body;
const fault = async(failSave=false,failGet=false,slowGet=false) => request("/__issue101","POST",{failSave,failGet,slowGet});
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
const has=(s,value)=>evaluate(s,`Boolean(document.body?.innerText.includes(${JSON.stringify(value)}))`);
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
  await until(async()=>(await fetch(api+"/__issue101")).ok,"synthetic API");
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
  const cookiesA=await login(fixture.credentials[0]), cookiesEditor=await login(fixture.credentials[2]), cookiesGenOnly=await login(fixture.credentials[3]);
  const auth=cookiesA.join("; "), editorAuth=cookiesEditor.join("; "), genOnly=cookiesGenOnly.join("; ");
  const a=await openSession(cookiesA), reviewer=await openSession(cookiesEditor), older=await openSession(cookiesEditor,390,850);
  const anonymous=await openSession([],390,850), publicBase="http://127.0.0.1:4186";
  await until(async()=>(await fetch(publicBase)).status<500,"built public site");
  const checkPublic=async(id)=>request("/api/v1/public/news/"+id);
  const create=await request("/api/v1/admin/news","POST",{title:"Synthetic review article",author:"Human fixture byline",categoryId:fixture.categoryId,thumbnailUrl:"https://example.test/fixture.png",thumbnailAltText:"Fixture photograph",content:encodeURIComponent("<p>Original manual draft</p>"),metaDescription:"Private test summary"},auth);
  assert.equal(create.status,201,JSON.stringify(create.body));
  const id=create.body.data.id,path="/api/v1/admin/news/"+id;
  const ref="PRIVATE_SOURCE_FIXTURE_ONLY",brief="PRIVATE_BRIEF_FIXTURE_ONLY";
  const generated=await request(path+"/suggestions","POST",{baseVersion:1,requestId:randomUUID(),brief,fields:["body"],sources:[{id:"source-1",excerpt:ref+" evidence does not support the quote."}]},auth);
  assert.equal(generated.status,201,JSON.stringify(generated.body));
  const generationId=generated.body.data.suggestionId;
  const applied=await request(path+"/suggestions/"+generationId+"/apply","POST",{expectedRevisionVersion:1,fields:["body"]},auth);
  assert.equal(applied.status,200,JSON.stringify(applied.body));
  assert.equal((await request(path+"/submit","POST",{newsId:id,version:2},auth)).status,200);
  await edit(reviewer,id);await edit(older,id);
  await until(()=>has(reviewer,"Original supplied excerpts"),"exact inline AI source evidence");
  check(await has(reviewer,"Unsupported quote")&&await has(reviewer,ref)&&await has(reviewer,"Submitted by:")&&await has(reviewer,"Human fixture byline"),"source excerpt, accepted model text, reporter and separate byline on one review screen");
  check(!(await enabled(reviewer,"Approve and publish")),"approval disabled until exact evidence acknowledgement");
  await evaluate(reviewer,`document.querySelector('[aria-label="AI review evidence"]').scrollIntoView({block:"start"})`);await screenshot(reviewer,"unsupported-quote-review");
  await until(()=>has(older,"Original supplied excerpts"),"older tab inline evidence");
  const target={newsId:id,version:2,aiEvidenceReviewed:true};
  const absent=(await request(path+"/approve","POST",{newsId:id,version:2},editorAuth));check(absent.status===409,"AI approval without separate source acknowledgement rejected");
  check((await request(path+"/approve","POST",target,genOnly)).status===403,"generate-only actor cannot approve");
  check((await request(path+"/approve","POST",{...target,actorId:fixture.reviewerId},editorAuth)).status===400,"forged actor ID rejected by strict API");
  check((await request(path+"/approve","POST",{...target,modelApproved:true},editorAuth)).status===400,"AI-generated approval flag rejected");
  const service=await fetch(api+path+"/approve",{method:"POST",headers:{Authorization:"Bearer "+fixture.serviceToken,"Content-Type":"application/json",Origin:base},body:JSON.stringify(target)});
  check(service.status===403,"noninteractive service with editor grants cannot approve");
  check((await checkPublic(id)).status===404,"unreviewed AI article remains private");
  await field(reviewer,"Return explanation","Unsupported quote must be removed and source checked.");
  await click(reviewer,"Return for changes");
  await until(async()=>(await request(path,"GET",undefined,auth)).body.data.reviewState==="RETURNED","human return");
  const corrected=await request(path,"PUT",{expectedRevisionVersion:2,content:encodeURIComponent("<p>Corrected verified fixture statement.</p>")},auth);
  assert.equal(corrected.status,200,JSON.stringify(corrected.body));
  check(corrected.body.data.aiAssisted===true,"provenance carried onto corrected draft");
  assert.equal((await request(path+"/submit","POST",{newsId:id,version:3},auth)).status,200);
  check((await request(path+"/approve","POST",target,editorAuth)).status===409,"old browser's exact revision cannot approve corrected revision");
  await edit(reviewer,id);await until(()=>has(reviewer,"Corrected verified fixture statement."),"new exact submitted snapshot");
  check(await has(reviewer,"Unsupported quote")&&await has(reviewer,ref),"old AI suggestion remains distinguished from corrected submitted text");
  const acknowledge=async(s)=>evaluate(s,`(()=>{const check=document.querySelector('[aria-label="AI review evidence"] input[type="checkbox"]');if(!check||check.disabled)throw Error("ack unavailable");check.click()})()`);
  await acknowledge(reviewer);await until(()=>enabled(reviewer,"Approve and publish"),"human acknowledgement enables confirmation");
  await click(reviewer,"Approve and publish");await until(()=>has(reviewer,"revision 3"),"exact approval confirmation");
  check((await checkPublic(id)).status===404,"acknowledgement and opening dialog do not publish");
  await click(reviewer,"Keep reviewing");check((await checkPublic(id)).status===404,"cancel confirmation does not publish");
  await click(reviewer,"Approve and publish");await click(reviewer,"Approve and publish now");
  await until(async()=>(await checkPublic(id)).status===200,"human approved public exact revision");
  const publicStory=(await checkPublic(id)).body.data;
  check(publicStory.aiDisclosure.label==="AI-assisted"&&publicStory.aiDisclosure.contributor==="NMDC AI Desk"&&publicStory.author==="Human fixture byline","reader-safe public AI identity and original byline");
  check(decodeURIComponent(publicStory.content).includes("Corrected verified fixture statement.")&&!JSON.stringify(publicStory).includes("Unsupported quote"),"public content is exact human reviewed copy");
  for(const marker of [ref,brief,generationId,"aiSourceContext","aiAssistance","aiEvidenceReviewed","reviewReason","reviewerId"])check(!JSON.stringify(publicStory).includes(marker),"private metadata omitted: "+marker);
  const h=(await request(path+"/history","GET",undefined,editorAuth)).body.data;
  const approval=h.find(e=>e.kind==="APPROVED"&&e.version===3), release=h.find(e=>e.kind==="RELEASED"&&e.version===3);
  const decisions=(await request("/__issue101/decision/"+id)).body.data;
  check(approval?.actorKind==="HUMAN_REVIEWER"&&approval.actorId===fixture.reviewerId&&approval.aiEvidenceReviewed===true&&approval.occurredAt===release.occurredAt,"exact history links approval, human reviewer and release timestamp");
  check(decisions.some(d=>d.version===3&&d.actorId===fixture.reviewerId&&d.aiEvidenceReviewed&&d.outcome==="APPROVED"),"persisted audit decision");
  await until(()=>has(reviewer,"Human source review acknowledged."),"timeline acknowledgement visible");
  await until(()=>has(reviewer,"AI generation requested"),"separate request visible in history");
  check(await has(reviewer,"AI suggestion generated")&&await has(reviewer,"AI suggestion accepted into private draft"),"separate AI request/result/acceptance timeline entries visible");
  await evaluate(reviewer,`document.querySelector('#news-publication-history-heading').scrollIntoView({block:"start"})`);await screenshot(reviewer,"review-timeline");
  await cdp("Page.navigate",{url:publicBase+"/news/"+publicStory.slug},anonymous);
  await until(async()=>await has(anonymous,"AI-assisted")&&await has(anonymous,"Corrected verified fixture statement.")&&await has(anonymous,"NMDC AI Desk")&&await has(anonymous,"Human fixture byline"),"public rendered article");
  check(await evaluate(anonymous,`(()=>{const t=document.body?.innerText??"";return t.includes("NMDC AI Desk")&&t.includes("Human fixture byline")&&!t.includes(${JSON.stringify(ref)})})()`),"mobile reader disclosure without private evidence");
  await evaluate(anonymous,`document.querySelector('[aria-label="AI assistance disclosure"]').scrollIntoView({block:"center"})`);await screenshot(anonymous,"public-ai-disclosure");
  await cdp("Page.navigate",{url:publicBase+"/news",},anonymous);
  await until(async()=>await has(anonymous,"AI-assisted")&&await has(anonymous,"Synthetic review article"),"archive card has disclosure");
  await cdp("Page.navigate",{url:publicBase+"/authors/nmdc-ai-desk"},anonymous);
  await until(()=>has(anonymous,"not a person or an autonomous publisher"),"transparent AI contributor profile");await screenshot(anonymous,"ai-profile");
  // A generated correction to a formerly human-only story must not leak disclosure until approved.
  const human=await request("/api/v1/admin/news","POST",{title:"Human-only fixture",author:"Human fixture writer",categoryId:fixture.categoryId,thumbnailUrl:"https://example.test/fixture.png",thumbnailAltText:"Fixture photograph",content:encodeURIComponent("<p>Human-only live.</p>")},auth);
  assert.equal(human.status,201);const hid=human.body.data.id,hpath="/api/v1/admin/news/"+hid;
  assert.equal((await request(hpath+"/submit","POST",{newsId:hid,version:1},auth)).status,200);
  assert.equal((await request(hpath+"/approve","POST",{newsId:hid,version:1},editorAuth)).status,200);
  check(!("aiDisclosure" in (await checkPublic(hid)).body.data),"manual-only approved story unchanged");
  const gen2=await request(hpath+"/suggestions","POST",{baseVersion:1,requestId:randomUUID(),brief:"Fixture correction",fields:["body"],sources:[]},auth);
  assert.equal(gen2.status,201);assert.equal((await request(hpath+"/suggestions/"+gen2.body.data.suggestionId+"/apply","POST",{expectedRevisionVersion:1,fields:["body"]},auth)).status,200);
  const unchanged=(await checkPublic(hid)).body.data;
  check(!unchanged.aiDisclosure&&decodeURIComponent(unchanged.content).includes("Human-only live."),"unapproved generated correction cannot mark or change live copy");
  check(!exceptions.length,"no uncaught browser runtime errors");
  console.log("All AI human review checks passed.");
} finally {
  ws?.close();
  for(const child of [app,backend,publicApp,chrome]) if(child.pid) try{process.kill(-child.pid,"SIGTERM");}catch{}
  await sleep(500);
  await rm(profile,{recursive:true,force:true});
}
