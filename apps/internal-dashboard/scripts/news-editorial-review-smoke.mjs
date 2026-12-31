// Actual built dashboard + disposable local PostgreSQL API only.
// Build with VITE_API_URL=http://127.0.0.1:8185 and public/dashboard URL http://127.0.0.1:4185.
// Run with NODE_ENV=test RBAC_TEST_DATABASE=1 DATABASE_URL=<loopback review51_* DB>,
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
assert.match(db.pathname, /^\/review51_[a-z0-9_]+$/);
const base = "http://127.0.0.1:4185", api = "http://127.0.0.1:8185";
const profile = await mkdtemp(join(tmpdir(), "review51-chrome-"));
const output = process.env.RUNNER_TEMP || "/tmp";
await mkdir(output, {recursive:true});
const app = spawn("pnpm", ["--filter","internal-dashboard","preview","--host","127.0.0.1","--port","4185"], {stdio:"ignore",detached:true});
const backend = spawn("pnpm", ["--filter","backend-api","exec","node","--import","tsx","tests/news-editorial-review-fixture.ts"], {stdio:["ignore","inherit","inherit"],detached:true});
const chrome = spawn(process.env.CHROME_BIN || "/usr/bin/google-chrome-stable", [
  "--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9287",`--user-data-dir=${profile}`,"about:blank"
], {stdio:"ignore",detached:true});
let ws, seq=0;
const pending = new Map(), dialogs = new Map(), exceptions = [], patchResponses = [], requests = [], reviewResponses=[];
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
const state = async()=> (await request("/__review51")).body;
const fault = async({failSave=false,failGet=false,slowGet=false,failQueue=false}={}) => request("/__review51","POST",{failSave,failGet,slowGet,failQueue});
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
// Focus the actual modal button, then send a keyboard activation.
async function keyboardButton(session,text,scope="document") {
  await evaluate(session,`(()=>{const b=[...${scope}.querySelectorAll("button")].find(x=>x.textContent.trim()===${JSON.stringify(text)});if(!b||b.disabled)throw Error("button unavailable");b.focus()})()`);
  await key(session,"Enter",13);
}
const modalHas=(s,text)=>evaluate(s,`document.querySelector('[role=alertdialog]')?.innerText.includes(${JSON.stringify(text)})??false`);
const modalVisible=s=>evaluate(s,`[...document.querySelectorAll('[role=alertdialog]')].some(e=>e.getBoundingClientRect().height>0)`);
const queueTotal=s=>evaluate(s,`document.querySelector('[aria-label="Awaiting review total"]')?.textContent.trim()`);
const itemPath=id=>`/api/v1/admin/news/${id}`;
const readerPath=id=>`/api/v1/public/news/${id}`;
async function expectState(id,auth,version,reviewState) {
  await until(async()=>{const r=await request(itemPath(id),"GET",undefined,auth);return r.status===200&&r.body.data.revisionVersion===version&&r.body.data.reviewState===reviewState},`revision ${version} ${reviewState}`);
}
async function queue(auth,total) {
  const r=await request("/api/v1/admin/news?reviewState=SUBMITTED","GET",undefined,auth);
  assert.equal(r.status,200,JSON.stringify(r.body));
  check(r.body.meta.total===total&&r.body.meta.reviewCounts.SUBMITTED===total,`actual queue and aggregate count = ${total}`);
}
async function saveLatest(s,id,auth,version,newTitle,newMeta) {
  await edit(s,id);
  await field(s,"Title",newTitle);
  await field(s,"Meta Description",newMeta);
  await click(s,"Save As Draft");
  await expectState(id,auth,version,"DRAFT");
  await queue(auth,0);
  await edit(s,id);
  await until(()=>enabled(s,"Submit for review"),"new draft review action enabled");
  await click(s,"Submit for review");
  await expectState(id,auth,version,"SUBMITTED");
  await until(()=>has(s,`Revision ${version} · Submitted for review`),"reporter submit state refreshed");
}
async function openApproval(s,version,titleText) {
  await click(s,"Approve and publish");
  await until(()=>modalHas(s,`revision ${version}`),"approval dialog");
  await sleep(420); // allow the dialog's enter transition/focus trap to settle
  check(await evaluate(s,`document.activeElement?.textContent.trim()!=="Approve and publish now"`),"approval confirmation is not preselected");
  check(await modalHas(s,titleText)&&await modalHas(s,"facts, quotes, sources, and attribution")&&await modalHas(s,"immediately"),"exact story/revision and explicit human approval checklist");
}
try {
  await until(async()=>(await fetch(api+"/__review51")).ok,"synthetic API");
  await until(async()=>(await fetch(base+"/dashboard/")).ok,"Vite");
  await until(async()=>(await fetch("http://127.0.0.1:9287/json/version")).ok,"Chrome");
  const version=await(await fetch("http://127.0.0.1:9287/json/version")).json();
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
    if(msg.method==="Network.responseReceived" && /\/api\/v1\/admin\/news\/\d+\/(submit|return|approve)$/.test(msg.params.response.url)) reviewResponses.push({session:msg.sessionId,status:msg.params.response.status,url:msg.params.response.url});
    if(msg.method==="Runtime.exceptionThrown") exceptions.push(msg.params.exceptionDetails?.exception?.description??msg.params.exceptionDetails?.text);
    const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);if(msg.error)p.reject(Error(msg.error.message));else p.resolve(msg.result);
  });
  const {credentials,categoryId}=await state();
  const cookiesA=await login(credentials[0]), cookiesB=await login(credentials[1]);
  const reporter=await openSession(cookiesA), editor=await openSession(cookiesB);
  const authA=cookiesA.join("; "),authB=cookiesB.join("; ");
  check(cookiesA[0]!==cookiesB[0],"independent real interactive reporter and publisher sessions");
  await navigate(reporter,"/dashboard/");
  await until(()=>has(reporter,"Drafts"),"reporter overview");
  check(!await has(reporter,"Awaiting review"),"reporter does not see publisher-only overview queue");
  await navigate(editor,"/dashboard/");
  await until(async()=>await queueTotal(editor)==="0","initial empty publisher queue");
  check(await has(editor,"No awaiting review"),"publisher overview empty queue");
  await fault({failQueue:true});
  await navigate(editor,"/dashboard/?range=all");
  await until(()=>has(editor,"Unable to load awaiting review"),"publisher queue error");
  await fault();
  await evaluate(editor,`[...document.querySelectorAll("section")].find(x=>x.getAttribute("aria-labelledby")==="queue-review").querySelector("button").click()`);
  await until(async()=>await queueTotal(editor)==="0","publisher queue retry");
  check(await has(editor,"No awaiting review"),"queue error and retry recover correct empty state");

  await navigate(reporter,"/dashboard/news/create");
  await until(()=>enabled(reporter,"Save As Draft"),"create form");
  await field(reporter,"Title","Synthetic reporter story");
  await click(reporter,"Save As Draft");
  let id;
  await until(async()=>{const r=await request("/api/v1/admin/news?q=Synthetic%20reporter%20story","GET",undefined,authA);id=r.body.data?.find(x=>x.title==="Synthetic reporter story")?.id;return Boolean(id)},"title-only UI draft saved");
  const titleOnly=(await request(itemPath(id),"GET",undefined,authA)).body.data;
  check(titleOnly.reviewState==="DRAFT"&&titleOnly.author===null&&titleOnly.content===null,"title-only saved privately, no automatic submission");
  check((await request(readerPath(id))).status===404,"private draft inaccessible in public API");
  await edit(reporter,id);
  await click(reporter,"Submit for review");
  await until(()=>has(reporter,"Complete the highlighted publication fields"),"incomplete submission blocked");
  await queue(authB,0);

  // Complete required synthetic fields (cover URL is fixture-only, no upload provider).
  const complete=await request(itemPath(id),"PUT",{expectedRevisionVersion:1, categoryId, author:"Synthetic reporter",
    thumbnailUrl:"https://example.test/cover.png",thumbnailAltText:"Synthetic cover description",
    content:encodeURIComponent("<p>Synthetic article body with sourced facts.</p>"),metaDescription:"First summary"},authA);
  assert.equal(complete.status,200,JSON.stringify(complete.body));
  await edit(reporter,id);
  try { await until(()=>enabled(reporter,"Submit for review"),"completed revision 2 review enabled"); }
  catch (error) {console.log("Review action diagnostic", await evaluate(reporter,'document.body.innerText.slice(0,3000)'));await screenshot(reporter,"review-action-diagnostic");throw error;}
  await click(reporter,"Submit for review");
  await expectState(id,authA,2,"SUBMITTED");
  await until(()=>has(reporter,"Revision 2 · Submitted for review"),"reporter status");
  check(!await enabled(reporter,"Approve and publish")&&!await enabled(reporter,"Return for changes"),"reporter has no approval/return controls");
  const forbidden=await request(itemPath(id)+"/approve","POST",{newsId:id,version:2},authA);
  check(forbidden.status===403,"backend independently rejects reporter approval");
  await queue(authB,1);
  await navigate(editor,"/dashboard/");
  await until(async()=>await queueTotal(editor)==="1","publisher overview total");
  check(await has(editor,"Synthetic reporter story"),"publisher overview includes submitted story");
  await evaluate(editor,`[...document.querySelectorAll("a")].find(x=>x.textContent.trim()==="View all awaiting review").click()`);
  await until(()=>has(editor,"Submitted for review · r2"),"filtered review list shows status and revision");
  check(await evaluate(editor,'new URL(location.href).searchParams.get("reviewState")==="SUBMITTED"'),"review filter links from overview with exact state");
  await evaluate(editor,`document.querySelector('a[aria-label="Review Synthetic reporter story"]').click()`);
  await until(()=>has(editor,"Submitted snapshot · revision 2"),"submitted review snapshot");
  check(await has(editor,"No currently published copy")&&await has(editor,"Source material and AI-assistance metadata are not available"),"no fabricated source/AI status; no live copy explicit");
  check(!(await enabled(editor,"Return for changes")),"return requires nonempty feedback");
  await field(editor,"Return explanation","Please verify and add source attribution.");
  await click(editor,"Return for changes");
  await expectState(id,authB,2,"RETURNED");
  await until(()=>has(editor,"Reviewer feedback"),"return feedback");
  check(await has(editor,"Please verify and add source attribution."),"reviewer feedback shown");
  await queue(authB,0);
  await edit(reporter,id);
  check(await has(reporter,"Please verify and add source attribution."),"reporter sees returned feedback");
  await field(reporter,"Title","Synthetic corrected story");
  await click(reporter,"Save As Draft");
  await expectState(id,authA,3,"DRAFT");
  await edit(reporter,id);
  await click(reporter,"Submit for review");
  await expectState(id,authA,3,"SUBMITTED");
  await queue(authB,1);
  await edit(editor,id);
  await until(()=>enabled(editor,"Approve and publish"),"fresh revision 3 review");
  await field(editor,"Return explanation","Unsaved reviewer note for revision three");
  await openApproval(editor,3,"Synthetic corrected story");
  await screenshot(editor,"approval-desktop");
  // Reporter supersedes the exact snapshot while publisher confirmation is open.
  await saveLatest(reporter,id,authA,4,"Synthetic newer story","Newer summary");
  await queue(authB,1);
  // Submit old version without forcing a refresh; server must reject it.
  await evaluate(editor,`[...document.querySelector('[role=alertdialog]').querySelectorAll("button")].find(b=>b.textContent.trim()==="Approve and publish now").click()`);
  await until(()=>has(editor,"Revision conflict or newer news data"),"stale approval recovery");
  check(reviewResponses.some(r=>r.session===editor&&r.status===409&&r.url.endsWith("/approve")),"stale approval rejected by server with actual HTTP 409");
  check(await has(editor,"Submitted snapshot · revision 3")&&!(await enabled(editor,"Approve and publish")),"old snapshot retained and stale approval disabled");
  check(await evaluate(editor,'document.querySelector(\'textarea[aria-label="Return explanation"]\')?.value==="Unsaved reviewer note for revision three"'),"stale approval preserves reviewer input");
  await click(editor,"Copy unsaved draft");
  await until(()=>has(editor,"Clipboard unavailable"),"stale reviewer copy");
  check(JSON.parse(await evaluate(editor,'document.querySelector(\'textarea[aria-label="Copy unsaved draft text"]\').value')).returnReason==="Unsaved reviewer note for revision three","recovery copy includes reviewer explanation");
  await dialogClick(editor,"Reload latest revision",true);
  await until(()=>has(editor,"Submitted snapshot · revision 4"),"explicit reopen latest revision");
  check(await enabled(editor,"Approve and publish"),"explicit reopen permits reviewing revision 4");
  await openApproval(editor,4,"Synthetic newer story");
  // Background refetch while the confirm dialog is open must invalidate the
  // modal, not retarget it to a newer revision.
  await saveLatest(reporter,id,authA,5,"Synthetic latest story","Latest summary");
  await cdp("Page.bringToFront",{},editor);
  await evaluate(editor,'window.dispatchEvent(new Event("focus"));document.dispatchEvent(new Event("visibilitychange"))');
  await until(()=>has(editor,"Revision conflict or newer news data"),"background newer revision detected");
  await until(async()=>!await modalVisible(editor),"stale confirmation closed by background refresh");
  check(!(await enabled(editor,"Approve and publish"))&&await has(editor,"Submitted snapshot · revision 4"),"background refresh cannot silently swap or approve version");
  await dialogClick(editor,"Reload latest revision",true);
  await until(()=>has(editor,"Submitted snapshot · revision 5"),"reopen revision five");
  await cdp("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false},editor);
  await openApproval(editor,5,"Synthetic latest story");
  check(await evaluate(editor,`(()=>{const dialog=document.querySelector('[role=alertdialog]');const buttons=[...dialog.querySelectorAll("button")].filter(b=>["Keep reviewing","Approve and publish now"].includes(b.textContent.trim()));return buttons.length===2&&buttons.every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})})()`),"390px approval controls fit viewport");
  await screenshot(editor,"approval-mobile");
  const beforeCancel=(await state()).reviews;
  await evaluate(editor,`[...document.querySelector('[role=alertdialog]').querySelectorAll("button")].find(b=>b.textContent.trim()==="Keep reviewing").focus()`);
  await key(editor,"Escape",27);
  await until(async()=>!await modalVisible(editor),"keyboard Escape cancels approval");
  check((await state()).reviews===beforeCancel,"confirmation cancel never publishes");
  await openApproval(editor,5,"Synthetic latest story");
  await keyboardButton(editor,"Approve and publish now","document.querySelector('[role=alertdialog]')");
  await expectState(id,authB,5,"APPROVED");
  await until(()=>has(editor,"Revision 5 · Approved"),"approval UI updated");
  const live=(await request(readerPath(id))).body.data;
  check(live.title==="Synthetic latest story"&&live.metaDescription==="Latest summary"&&!Object.hasOwn(live,"liveSnapshot"),"explicit human approval publishes exact snapshot immediately; public API omits internal comparison");
  await queue(authB,0);
  await navigate(editor,"/dashboard/");
  await until(async()=>await queueTotal(editor)==="0","overview refreshed after approval");
  check(await has(editor,"No awaiting review"),"overview total and empty state refreshed");
  // Published story can have a new working revision. Live comparison must
  // remain the actual approved version, not the latest working draft.
  await saveLatest(reporter,id,authA,6,"Synthetic second public version","Updated summary");
  check((await request(readerPath(id))).body.data.title==="Synthetic latest story","new private draft/submission does not replace public copy");
  await edit(editor,id);
  await until(()=>has(editor,"Changes from live revision 5"),"live comparison available");
  check(await has(editor,"Submitted snapshot · revision 6")&&await has(editor,"Changes from live revision 5"),"submitted and live version labels are exact");
  await evaluate(editor,`(()=>{const section=document.querySelector('[aria-label="Changes from live revision"]');for(const e of section.querySelectorAll("details"))e.open=true;section.scrollIntoView({block:"center"})})()`);
  check(await has(editor,"Synthetic latest story")&&await has(editor,"Synthetic second public version")&&await has(editor,"Updated summary")&&await has(editor,"Latest summary"),"actual live versus submitted changed values visible");
  await screenshot(editor,"live-comparison-mobile");
  await openApproval(editor,6,"Synthetic second public version");
  await keyboardButton(editor,"Approve and publish now","document.querySelector('[role=alertdialog]')");
  await expectState(id,authB,6,"APPROVED");
  check((await request(readerPath(id))).body.data.title==="Synthetic second public version","new approval replaces public with exact version");
  await queue(authB,0);
  // Publication history: exact saved revisions, stable pages, and no loss of
  // unsaved editor state when opening a historic private preview.
  for(let v=6;v<23;v++){
    const saved=await request(itemPath(id),"PATCH",{expectedRevisionVersion:v,title:"History correction "+(v+1)},authA);
    assert.equal(saved.status,200,JSON.stringify(saved.body));
  }
  await cdp("Page.bringToFront",{},editor);
  await edit(editor,id);
  const historySection=`document.querySelector('[aria-labelledby="news-publication-history-heading"]')`;
  const timeline=()=>evaluate(editor,`${historySection}?.innerText??""`);
  await until(async()=>(await timeline()).includes("Correction draft saved"),"actual history loaded");
  check(await evaluate(editor,`${historySection}.querySelectorAll("ol li").length===20`),"history page shows bounded 20 events");
  const newest=await evaluate(editor,`${historySection}.querySelector("ol li").innerText`);
  check(newest.includes("Revision 23")&&newest.includes("Correction draft saved")&&newest.includes("Account ID:"),"latest event names exact revision and account");
  await keyboardButton(editor,"Older events",historySection);
  await until(async()=>(await timeline()).includes("Page 2"),"older history page loaded");
  check((await timeline()).includes("Returned for changes")&&(await timeline()).includes("Please verify and add source attribution."),"older history contains authorized feedback");
  check(!(await timeline()).includes("Revision 23"),"older page has no duplicate newest event");
  await field(editor,"Title","Unsaved timeline recovery title");
  await evaluate(editor,`(()=>{const row=[...${historySection}.querySelectorAll("li")].find(li=>li.innerText.includes("Returned for changes"));const button=row.querySelector("button");button.scrollIntoView({block:"center"});button.focus();})()`);
  const focusedId=await evaluate(editor,"document.activeElement.id");
  await key(editor,"Enter",13);
  await until(()=>has(editor,"Private revision preview"),"history opens private preview");
  check(await evaluate(editor,'new URL(location.href).searchParams.get("previewVersion")==="2"'),"history link uses exact returned version");
  await until(()=>has(editor,"Synthetic reporter story"),"exact historic story appears");
  await screenshot(editor,"history-exact-preview");
  await keyboardButton(editor,"Return to editor","document.querySelector('[role=dialog]')");
  await until(async()=>!(await evaluate(editor,'new URL(location.href).searchParams.has("previewVersion")')),"close history preview");
  check(await title(editor)==="Unsaved timeline recovery title","return keeps unsaved editor title");
  await until(()=>evaluate(editor,`document.activeElement.id===${JSON.stringify(focusedId)}`),"history preview restores source keyboard focus");
  check((await timeline()).includes("Page 2"),"history preview preserves pagination");
  await keyboardButton(editor,"Newer events",historySection);
  await until(async()=>(await timeline()).includes("Page 1"),"newer history navigation");
  check((await timeline()).includes("Correction draft saved"),"newer page returns to newest events");
  await evaluate(editor,`${historySection}.scrollIntoView({block:"start"})`);
  check(await evaluate(editor,`(()=>{const row=${historySection}.querySelector("li");const r=row.getBoundingClientRect();return parseFloat(getComputedStyle(row.querySelector("h3")).fontSize)<=20&&r.left>=0&&r.right<=innerWidth})()`),"compact history events fit the 390px mobile layout");
  await screenshot(editor,"history-mobile");
  const noPrivate=(await request(readerPath(id))).body.data;
  check(!JSON.stringify(noPrivate).includes("Please verify and add source attribution.")&&!Object.hasOwn(noPrivate,"publicationEvents"),"public API does not reveal staff history");
  // A separately authenticated editor leaves a genuine review decision,
  // then that fixed synthetic account is removed from the directory.
  const legacy=await request("/api/v1/admin/news","POST",{title:"Historical editor test",thumbnailUrl:"https://example.test/fixture.jpg",thumbnailAltText:"Synthetic cover"},authA);
  const legacyId=legacy.body.data.id;
  const legacyActorCookies=await login(credentials[2]);
  assert.equal((await request(itemPath(legacyId)+"/submit","POST",{newsId:legacyId,version:1},authA)).status,200);
  const legacyFeedback="Synthetic historical actor feedback";
  assert.equal((await request(itemPath(legacyId)+"/return","POST",{newsId:legacyId,version:1,reason:legacyFeedback},legacyActorCookies.join("; "))).status,200);
  const retired=await request("/__review51","POST",{retireHistoricalActor:true});
  assert.equal(retired.status,200);
  // We deliberately leave the unsaved title after the preview check.
  // A separate browser navigation should accept its beforeunload prompt.
  dialogs.set(editor,true);
  await edit(editor,legacyId);
  await until(async()=>(await timeline()).includes("Former or unavailable staff account"),"former actor displayed");
  check((await timeline()).includes(retired.body.actorId)&&(await timeline()).includes(legacyFeedback),"missing actor retains exact ID and authorized feedback");
  await evaluate(editor,`${historySection}.scrollIntoView({block:"start"})`);
  await screenshot(editor,"history-missing-actor");
  const logoutStatus=await evaluate(editor,`fetch(${JSON.stringify(api+"/api/v1/auth/logout")},{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:"{}"}).then(r=>r.status)`);
  check(logoutStatus===200||logoutStatus===204,"actual history browser session logged out");
  await navigate(editor,"/login");
  await cdp("Page.navigate",{url:base+"/dashboard/news/"+legacyId+"/edit"},editor);
  await until(async()=>!await evaluate(editor,`!!${historySection}`),"history removed with authenticated session loss");
  check(!await has(editor,legacyFeedback)&&!await has(editor,retired.body.actorId),"signed-out browser does not render former actor or private feedback");
  check(!exceptions.length,"no uncaught browser runtime exceptions");
  console.log("All editorial review browser checks passed.");
} finally {
  ws?.close();
  for(const child of [app,backend,chrome]) if(child.pid) try{process.kill(-child.pid,"SIGTERM");}catch{}
  await sleep(500);
  await rm(profile,{recursive:true,force:true});
}
