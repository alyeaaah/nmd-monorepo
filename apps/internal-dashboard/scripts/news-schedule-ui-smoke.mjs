// Actual built dashboard + disposable local PostgreSQL API only.
// Build with VITE_API_URL=http://127.0.0.1:8185 and public/dashboard URL http://127.0.0.1:4185.
// Run with NODE_ENV=test RBAC_TEST_DATABASE=1 DATABASE_URL=<loopback issue83_* DB>,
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
assert.match(db.pathname, /^\/issue83_[a-z0-9_]+$/);
const base = "http://127.0.0.1:4185", api = "http://127.0.0.1:8185";
const profile = await mkdtemp(join(tmpdir(), "issue83-chrome-"));
const output = process.env.RUNNER_TEMP || "/tmp";
await mkdir(output, {recursive:true});
const app = spawn("pnpm", ["--filter","internal-dashboard","preview","--host","127.0.0.1","--port","4185"], {stdio:"ignore",detached:true});
const backend = spawn("pnpm", ["--filter","backend-api","exec","node","--import","tsx","tests/news-ai-human-review-fixture.ts"], {stdio:["ignore","inherit","inherit"],detached:true});
const chrome = spawn(process.env.CHROME_BIN || "/usr/bin/google-chrome-stable", [
  "--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9286",`--user-data-dir=${profile}`,"about:blank"
], {stdio:"ignore",detached:true});
let ws, seq=0;
const pending = new Map(), dialogs = new Map(), exceptions = [], patchResponses = [], requests = [], writes = [];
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
const fault = async(mode="normal") => request("/__issue101","POST",{mode});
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
async function navigate(s,path) {
  await cdp("Page.navigate",{url:"about:blank"},s);
  await until(()=>evaluate(s,'location.href==="about:blank"'),"prior document unloaded");
  await cdp("Page.navigate",{url:base+path},s);
  await until(()=>evaluate(s,`location.pathname===${JSON.stringify(new URL(base+path).pathname)}`),"target route loaded");
}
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
    if(msg.method==="Network.requestWillBeSent" && /\/schedule(?:\/cancel)?$/.test(msg.params.request.url) && msg.params.request.method==="POST") writes.push(msg.params.request.url);
    if(msg.method==="Runtime.exceptionThrown") exceptions.push(msg.params.exceptionDetails?.exception?.description??msg.params.exceptionDetails?.text);
    const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);if(msg.error)p.reject(Error(msg.error.message));else p.resolve(msg.result);
  });


  const fixture=await state();
  const cookiesWriter=await login(fixture.credentials[0]), cookiesEditor=await login(fixture.credentials[2]);
  const writerAuth=cookiesWriter.join("; "), editorAuth=cookiesEditor.join("; ");
  const writer=await openSession(cookiesWriter), editor=await openSession(cookiesEditor,390,850);
  const checkPublic=async(id)=>request("/api/v1/public/news/"+id);
  const createSubmitted=async(label)=>{
    const created=await request("/api/v1/admin/news","POST",{title:label,author:"Human fixture byline",categoryId:fixture.categoryId,thumbnailUrl:"https://example.test/fixture.png",thumbnailAltText:"Fixture photograph",content:encodeURIComponent("<p>Original manual draft</p>"),metaDescription:"Private test summary"},writerAuth);
    assert.equal(created.status,201,JSON.stringify(created.body));
    const id=created.body.data.id;
    assert.equal((await request("/api/v1/admin/news/"+id+"/submit","POST",{newsId:id,version:1},writerAuth)).status,200);
    return id;
  };
  const job=async id=>(await request("/api/v1/admin/news/"+id+"/schedule","GET",undefined,editorAuth)).body.data;
  const fill=async(s,time="2030-01-15T12:30",zone="Asia/Jakarta")=>{
    await until(()=>evaluate(s,"Boolean(document.querySelector('[aria-label=\"Local release date and time\"]'))"),"schedule time field");
    await field(s,"Release time zone",zone);
    await field(s,"Local release date and time",time);
  };
  const modalVisible=s=>evaluate(s,"[...document.querySelectorAll('[role=alertdialog]')].some(e=>e.getBoundingClientRect().height>0)");
  async function modalConfirm(s,label,times=1){
    await until(()=>modalVisible(s),"confirmation dialog");
    await evaluate(s,`(()=>{const b=[...document.querySelectorAll('[role=alertdialog] button')].find(x=>x.textContent.trim()===${JSON.stringify(label)});if(!b||b.disabled)throw Error("confirm unavailable");for(let i=0;i<${times};i++)b.click()})()`);
  }
  const id=await createSubmitted("Synthetic scheduled story");
  const path="/api/v1/admin/news/"+id;
  await edit(writer,id);
  check(!(await enabled(writer,"Approve and schedule")),"reporter cannot schedule");
  await edit(editor,id);
  await until(()=>has(editor,"No scheduled release"),"empty release state");
  await fill(editor,"2030-03-10T02:30","America/New_York");
  await until(()=>has(editor,"does not exist"),"DST gap rejected");
  check(!(await enabled(editor,"Approve and schedule")),"DST gap blocks submission");
  await fill(editor,"2030-11-03T01:30","America/New_York");
  await until(()=>has(editor,"occurs twice"),"ambiguous DST rejected");
  check(!(await enabled(editor,"Approve and schedule")),"DST fold blocks submission");
  await fill(editor,"2020-01-01T00:00","UTC");
  await until(()=>has(editor,"Choose a future time"),"past time rejected");
  await fill(editor);
  await until(()=>enabled(editor,"Approve and schedule"),"valid future time");
  check(await has(editor,"2030-01-15T05:30:00.000Z"),"exact UTC preview");
  await evaluate(editor,`document.querySelector(${JSON.stringify('[aria-label="Scheduled publication"]')}).scrollIntoView({block:"start"})`);
  await screenshot(editor,"schedule-mobile");
  check(await evaluate(editor,`(()=>{const b=${button("Approve and schedule")};b.focus();return document.activeElement===b})()`),"schedule action keyboard focus");
  await key(editor,"Enter",13);
  await until(()=>modalVisible(editor),"keyboard confirmation");
  check((await checkPublic(id)).status===404&&await job(id)===null,"dialog and preview make no public change");
  await screenshot(editor,"schedule-confirm");
  // Duplicate clicks in a single browser event must never duplicate approval.
  await modalConfirm(editor,"Approve and schedule",2);
  await until(async()=>(await job(id))?.state==="PENDING","pending scheduled release");
  await until(()=>has(editor,"Pending release"),"pending editor state");
  const pendingJob=await job(id);
  check(pendingJob.version===1&&pendingJob.approvingEditor&&pendingJob.approvedAt&&pendingJob.scheduledFor==="2030-01-15T05:30:00.000Z","persisted approval metadata and exact instant");
  check(writes.filter(url=>url.endsWith(path+"/schedule")).length===1,"double click sends one schedule write");
  check((await checkPublic(id)).status===404,"pending approval remains private");
  await screenshot(editor,"schedule-pending");
  await navigate(editor,"/dashboard/news");
  await until(()=>evaluate(editor,'location.pathname==="/dashboard/news" && !!document.querySelector("table") && document.body.innerText.includes("Pending release")'),"staff list pending state");
  check(await has(editor,pendingJob.approvingEditor)&&await has(editor,pendingJob.scheduledFor),"staff queue shows approver and planned UTC");
  check(!JSON.stringify((await request("/api/v1/public/news")).body).includes("scheduledRelease"),"public list does not disclose private schedule");
  await edit(editor,id);await until(()=>enabled(editor,"Cancel scheduled release"),"cancellation available");
  await click(editor,"Cancel scheduled release");await modalConfirm(editor,"Cancel release");
  await until(async()=>(await job(id))?.state==="CANCELLED","confirmed cancellation");
  await until(()=>has(editor,"Cancelled"),"cancelled editor state");
  check((await checkPublic(id)).status===404,"cancelled story remains private");
  const retryId=await createSubmitted("Synthetic retry story");
  await edit(editor,retryId);
  await fill(editor);await until(()=>enabled(editor,"Approve and schedule"),"retry schedule ready");
  await fault("schedule-write-error");await click(editor,"Approve and schedule");await modalConfirm(editor,"Approve and schedule");
  await until(()=>has(editor,"The action may already have completed."),"failed write recovery message");
  check(await job(retryId)===null,"failed request not blindly repeated");
  await fault("normal");
  await until(()=>enabled(editor,"Approve and schedule"),"refresh permits deliberate retry");
  await fault("schedule-lost-permission");await click(editor,"Approve and schedule");await modalConfirm(editor,"Approve and schedule");
  await until(()=>has(editor,"Publishing permission changed or could not be verified."),"lost permission safe recovery");
  check(await job(retryId)===null,"forbidden request cannot queue");
  check(!(await enabled(editor,"Approve and schedule")),"revoked publisher cannot retry the old decision");
  await fault("normal");
  await click(editor,"Refresh publishing permissions");
  await until(()=>evaluate(editor,"Boolean(document.querySelector('[aria-label=\"Local release date and time\"]'))"),"restored permission and fresh query");
  await edit(editor,retryId);await fill(editor);
  await until(()=>enabled(editor,"Approve and schedule"),"exact resubmission candidate");
  await click(editor,"Approve and schedule");
  const retryPath="/api/v1/admin/news/"+retryId;
  const generated=await request(retryPath+"/suggestions","POST",{baseVersion:1,requestId:randomUUID(),brief:"Synthetic replacement",fields:["title"],sources:[{id:"source-1",excerpt:"Fixture evidence"}]},writerAuth);
  assert.equal(generated.status,201,JSON.stringify(generated.body));
  const applied=await request(retryPath+"/suggestions/"+generated.body.data.suggestionId+"/apply","POST",{expectedRevisionVersion:1,fields:["title"]},writerAuth);
  assert.equal(applied.status,200,JSON.stringify(applied.body));
  // Either reactive invalidation closes the dialog, or exact backend comparison
  // returns conflict. In both cases no stale approval is accepted.
  if(await modalVisible(editor)) await modalConfirm(editor,"Approve and schedule");
  await until(async()=>{
    const current=await request(retryPath,"GET",undefined,editorAuth);
    return current.status===200&&current.body.data.revisionVersion===2&&current.body.data.reviewState==="DRAFT"&&await job(retryId)===null;
  },"new AI revision remains an unscheduled draft");
  await until(async()=>!(await modalVisible(editor)),"stale confirmation invalidated or conflict returned");
  check(!(await enabled(editor,"Approve and schedule")),"stale confirmation cannot retry");
  if(await enabled(editor,"Reload latest revision")){
    await dialogClick(editor,"Reload latest revision",true);
  }else{
    await edit(editor,retryId);
  }
  await until(()=>has(editor,"Revision 2 · Draft"),"fresh draft review requirement");
  check(!(await enabled(editor,"Approve and schedule")),"AI replacement has no scheduling action before fresh review");
  check((await checkPublic(retryId)).status===404,"AI replacement remains private");
  await screenshot(editor,"schedule-requires-review");
  check(exceptions.length===0,"no uncaught browser exceptions");
  console.log("SCHEDULE_UI_PASS");
} finally {
  ws?.close();
  for (const child of [app,backend,chrome]) {try{process.kill(-child.pid,"SIGTERM");}catch{}}
  await sleep(500);
  await rm(profile,{recursive:true,force:true}).catch(()=>{});
}
