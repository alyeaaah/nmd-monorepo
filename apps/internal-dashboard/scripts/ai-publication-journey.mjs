// Actual built dashboard + disposable local PostgreSQL API only.
// Build with VITE_API_URL=http://127.0.0.1:8185 and public/dashboard URL http://127.0.0.1:4185.
// Run with NODE_ENV=test RBAC_TEST_DATABASE=1 DATABASE_URL=<loopback issue102_* DB>,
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
assert.match(db.pathname, /^\/issue102_[a-z0-9_]+$/);
const base = "http://127.0.0.1:4185", api = "http://127.0.0.1:8185";
const profile = await mkdtemp(join(tmpdir(), "issue102-chrome-"));
const output = process.env.RUNNER_TEMP || "/tmp";
await mkdir(output, {recursive:true});
const app = spawn("pnpm", ["--filter","internal-dashboard","preview","--host","127.0.0.1","--port","4185"], {stdio:"ignore",detached:true});
const publicApp = spawn("pnpm",["--filter","public-site","exec","next","start","-H","127.0.0.1","-p","4186"],{stdio:"ignore",detached:true});
const backend = spawn("pnpm", ["--filter","backend-api","exec","node","--import","tsx","tests/ai-publication-journey-fixture.ts"], {stdio:["ignore","inherit","inherit"],detached:true});
const chrome = spawn(process.env.CHROME_BIN || "/usr/bin/google-chrome-stable", [
  "--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9286",`--user-data-dir=${profile}`,"about:blank"
], {stdio:"ignore",detached:true});
let ws, seq=0;
const pending = new Map(), dialogs = new Map(), exceptions = [], patchResponses = [], requests = [], unexpectedDialogs=[];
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
const state = async()=> (await request("/__issue102")).body;
const fault = async(failSave=false,failGet=false,slowGet=false) => request("/__issue102","POST",{failSave,failGet,slowGet});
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
  await until(async()=>(await fetch(api+"/__issue102")).ok,"synthetic API");
  await until(async()=>(await fetch(base+"/dashboard/")).ok,"Vite");
  await until(async()=>(await fetch("http://127.0.0.1:9286/json/version")).ok,"Chrome");
  const version=await(await fetch("http://127.0.0.1:9286/json/version")).json();
  console.log("Browser "+version.Browser);
  ws=new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
  ws.addEventListener("message",event=>{
    const msg=JSON.parse(event.data);
    if(msg.method==="Page.javascriptDialogOpening"){
      if(!dialogs.has(msg.sessionId))unexpectedDialogs.push(msg.params.type);
      const accept=dialogs.get(msg.sessionId)??false;dialogs.delete(msg.sessionId);
      void cdp("Page.handleJavaScriptDialog",{accept},msg.sessionId);
    }
    if(msg.method==="Network.responseReceived" && msg.params.response.url.startsWith(api)) requests.push({session:msg.sessionId,status:msg.params.response.status,url:msg.params.response.url});
    if(msg.method==="Network.responseReceived" && /\/api\/v1\/admin\/news\/\d+$/.test(msg.params.response.url)) patchResponses.push({session:msg.sessionId,status:msg.params.response.status});
    if(msg.method==="Runtime.exceptionThrown") exceptions.push(msg.params.exceptionDetails?.exception?.description??msg.params.exceptionDetails?.text);
    const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);if(msg.error)p.reject(Error(msg.error.message));else p.resolve(msg.result);
  });



  const fixture=await state();
  const [reporter,manual,editor,genOnly]=await Promise.all(fixture.credentials.slice(0,4).map(login));
  const auth=reporter.join("; "), editorAuth=editor.join("; "), genAuth=genOnly.join("; ");
  const a=await openSession(reporter), e=await openSession(editor), older=await openSession(editor,390,850), anonymous=await openSession([],390,850);
  const publicBase="http://127.0.0.1:4186";
  await until(async()=>(await fetch(publicBase)).status<500,"built public site");
  const {generatedMarker,discardedMarker,correctionMarker,liveMarker,privateSource,unsupportedMarker}=fixture;
  const pub="/api/v1/public/news",adm="/api/v1/admin/news";
  const mode=async(value)=>request("/__issue102","POST",{mode:value});
  const baseFields={author:"Human fixture writer",categoryId:fixture.categoryId,thumbnailUrl:"https://example.test/fixture.png",thumbnailAltText:"Synthetic cover photograph"};
  const create=async(title,content,extra={})=>request(adm,"POST",{...baseFields,title,content:encodeURIComponent("<p>"+content+"</p>"),metaDescription:title,...extra},auth);
  const post=async(id,verb,version,who=auth,extra={})=>request(adm+"/"+id+"/"+verb,"POST",{newsId:id,version,...extra},who);
  const get=async(id)=>request(adm+"/"+id,"GET",undefined,auth);
  const save=async(id,version,changes)=>request(adm+"/"+id,"PUT",{expectedRevisionVersion:version,...changes},auth);
  const jsonPublic=async(path)=>request(pub+path);
  const assertDenied=(r,label)=>check([400,401,403,409,422].includes(r.status),label+" ("+r.status+")");
  const textOf=async(path)=>{const r=await fetch(publicBase+path);return {status:r.status,text:await r.text()};};
  const checkAbsent=(value,markers,label)=>check(markers.every(m=>!value.includes(m)),label);
  const clickCheckbox=async(session,label)=>evaluate(session,`(()=>{const l=[...document.querySelectorAll('label')].find(l=>l.innerText.trim()===${JSON.stringify(label)});if(!l)throw Error("checkbox missing");l.querySelector("input").click()})()`);
  const acknowledge=async(s)=>evaluate(s,`(()=>{const input=document.querySelector('[aria-label="AI review evidence"] input[type="checkbox"]');if(!input||input.disabled)throw Error("ack unavailable");input.click()})()`);
  const reviewHuman=async(s,id,version)=>{
    await edit(s,id);
    await until(()=>has(s,"Original supplied excerpts"),"exact evidence "+version);
    await acknowledge(s);await until(()=>enabled(s,"Approve and publish"),"acknowledgement");
    await click(s,"Approve and publish");await until(()=>has(s,"Approve and publish now"),"confirmation "+version);
    await click(s,"Approve and publish now");
    await until(async()=>{const x=await get(id);return x.body.data.reviewState==="APPROVED"&&x.body.data.revisionVersion===version;},"approval exact "+version);
  };
  // Manual live companion provides a real, different live marker on public routes.
  const companion=await create(liveMarker+" companion",liveMarker+" reference article");assert.equal(companion.status,201);
  const cid=companion.body.data.id, cslug=companion.body.data.slug;
  assert.equal((await post(cid,"submit",1)).status,200);
  assert.equal((await post(cid,"approve",1,editorAuth)).status,200);
  await until(async()=> (await textOf("/")).text.includes(liveMarker),"warm homepage live companion");
  const liveBefore=(await jsonPublic("/"+cid)).body.data;
  const draft=await create("Synthetic AI journey draft","Manual fixture placeholder");assert.equal(draft.status,201);
  const id=draft.body.data.id, slug=draft.body.data.slug, path=adm+"/"+id;
  const articlePath="/news/"+encodeURIComponent(slug), companionPath="/news/"+encodeURIComponent(cslug);
  const privateMarkers=[discardedMarker,generatedMarker,correctionMarker,privateSource,unsupportedMarker];
  const publicSurfaces=async(hidden,phase,expectedLiveMarker)=>{
    const out=await Promise.all([
      jsonPublic("/"+id),jsonPublic("/slug/"+encodeURIComponent(slug)),jsonPublic("/lead"),
      jsonPublic("?pageSize=100"),jsonPublic("?categoryId="+fixture.categoryId+"&pageSize=100"),
      jsonPublic("?q="+encodeURIComponent(generatedMarker)),textOf("/"),textOf("/news"),
      textOf("/section/"+encodeURIComponent(fixture.categorySlug)),textOf(companionPath),
      textOf(articlePath),textOf("/news/"+id),textOf("/sitemap.xml")
    ]);
    const markerScope=out.map(v=>v.text??JSON.stringify(v.body)).join("\n");
    checkAbsent(markerScope,hidden,phase+" all API/SSR surfaces exclude private markers");
    if(expectedLiveMarker){
      check(out[0].status===200&&out[1].status===200&&JSON.stringify(out[0].body).includes(expectedLiveMarker)&&JSON.stringify(out[1].body).includes(expectedLiveMarker),phase+" slug and numeric id agree on approved copy");
      check(out[10].status===200&&out[10].text.includes(expectedLiveMarker)&&out[11].text.includes(expectedLiveMarker)&&out[10].text.match(/<title>[^<]*<\/title>/i)?.[0].includes(expectedLiveMarker),phase+" public article and title metadata refer to approved copy");
      check([6,7,8,9].every(i=>out[i].text.includes(expectedLiveMarker)),phase+" homepage, archive, section and related cards show approved copy");
      check(out[12].text.includes(articlePath),phase+" sitemap contains approved canonical URL");
    }else{
      check(out[0].status===404&&out[1].status===404,phase+" private slug and numeric ID return 404");
      check(out[10].status===404&&out[11].status===404&&!out[12].text.includes(articlePath),phase+" rendered routes and sitemap exclude draft canonical");
      const search=await textOf("/news?q="+encodeURIComponent(generatedMarker));
      check(search.text.includes("No published news found."),phase+" filtered reader search has no private results");
    }
    check(JSON.stringify((await jsonPublic("/"+cid)).body.data)===JSON.stringify(liveBefore),phase+" unrelated live companion unchanged");
  };
  await publicSurfaces(privateMarkers,"initial private draft",null);
  assertDenied(await create("Rejected publish","Never public",{publicationStatus:"PUBLISHED"}),"create-as-published denied");
  assertDenied(await save(id,1,{title:"Rejected status",publicationStatus:"PUBLISHED"}),"direct update to published denied");
  assertDenied(await request(path+"/publish","POST",baseFields,editorAuth),"direct legacy publish denied");
  // Explicit CMS generation, discard, regenerate, apply all selected fields.
  await edit(a,id);await click(a,"Generate draft");await field(a,"AI brief","Synthetic fixture only");
  await click(a,"Add reference excerpt");await field(a,"Reference 1",privateSource+" no support for quote");
  await mode("discard");await click(a,"Generate suggestion");await until(()=>has(a,discardedMarker),"first generated suggestion");
  await publicSurfaces(privateMarkers,"generated but unapplied",null);
  await click(a,"Discard suggestion");await until(()=>has(a,"Suggestion discarded."),"discard persisted");
  await mode("normal");await click(a,"Generate suggestion");await until(()=>has(a,generatedMarker),"regenerated suggestion");
  for(const f of ["Apply Headline","Apply Summary","Apply Body"])await clickCheckbox(a,f);
  await click(a,"Apply selected fields");await click(a,"Apply to private draft");
  await until(async()=>(await get(id)).body.data.revisionVersion===2,"apply exact revision 2");
  check((await get(id)).body.data.reviewState==="DRAFT","apply did not submit or publish");
  await publicSurfaces(privateMarkers,"applied private draft",null);
  await edit(a,id);await until(()=>enabled(a,"Submit for review"),"submission readiness");await click(a,"Submit for review");
  await until(async()=>(await get(id)).body.data.reviewState==="SUBMITTED","reporter submitted");
  await publicSurfaces(privateMarkers,"submitted but unapproved",null);
  await edit(e,id);await edit(older,id);await until(()=>has(e,unsupportedMarker),"reviewer sees unsupported material");
  const target={newsId:id,version:2,aiEvidenceReviewed:true};
  assertDenied(await post(id,"approve",2,genAuth,{aiEvidenceReviewed:true}),"generation-only approval denied");
  assertDenied(await post(id,"approve",2,auth,{aiEvidenceReviewed:true}),"reporter approval denied");
  assertDenied(await post(id,"approve",2,editorAuth,{aiEvidenceReviewed:true,actorId:fixture.reviewerId}),"client actor forgery denied");
  assertDenied(await post(id,"approve",2,editorAuth,{aiEvidenceReviewed:true,modelApproved:true}),"client model decision denied");
  const service=await fetch(api+path+"/approve",{method:"POST",headers:{Authorization:"Bearer "+fixture.serviceToken,"Content-Type":"application/json",Origin:base},body:JSON.stringify(target)});
  check([401,403].includes(service.status),"noninteractive service approval denied");
  const disabled=await request(path+"/approve","POST",target,"dx_session="+fixture.disabledToken);
  check([401,403].includes(disabled.status),"disabled editor approval denied");
  assertDenied(await post(id,"approve",2,editorAuth),"missing human source acknowledgement denied");
  await field(e,"Return explanation","Fixture unsupported material must be removed.");
  await click(e,"Return for changes");await until(async()=>(await get(id)).body.data.reviewState==="RETURNED","returned");
  assert.equal((await save(id,2,{content:encodeURIComponent("<p>"+generatedMarker+" corrected human-reviewed body.</p>")})).status,200);
  assert.equal((await post(id,"submit",3)).status,200);
  assertDenied(await post(id,"approve",2,editorAuth,{aiEvidenceReviewed:true}),"old browser version rejected");
  assertDenied(await request(path+"/approve","POST",{newsId:cid,version:3,aiEvidenceReviewed:true},editorAuth),"different article target rejected");
  await publicSurfaces(privateMarkers,"corrected/resubmitted but unapproved",null);
  await reviewHuman(e,id,3);
  await until(async()=> (await textOf(articlePath)).text.includes(generatedMarker),"approved public cache refreshed");
  await publicSurfaces([discardedMarker,correctionMarker,privateSource,unsupportedMarker],"human approved",generatedMarker);
  const approved=(await jsonPublic("/"+id)).body.data;
  check(approved.aiDisclosure?.contributor==="NMDC AI Desk"&&approved.author===baseFields.author,"approved public AI label with separate human byline");
  const history=(await request(path+"/history","GET",undefined,editorAuth)).body.data;
  const event=history.find(x=>x.kind==="APPROVED"&&x.version===3),release=history.find(x=>x.kind==="RELEASED"&&x.version===3);
  check(event.actorKind==="HUMAN_REVIEWER"&&event.actorId===fixture.reviewerId&&event.aiEvidenceReviewed&&event.occurredAt===release.occurredAt,"human identity/version/time agree across audit and release");
  const search=(await jsonPublic("?q="+encodeURIComponent(generatedMarker))).body.data;
  check(search.some(x=>x.id===id),"approved query finds exact public article");
  await cdp("Page.navigate",{url:publicBase+articlePath},anonymous);
  await until(async()=>await has(anonymous,generatedMarker)&&await has(anonymous,"AI-assisted"),"reader actually sees approved article");
  check(!(await has(anonymous,privateSource)),"browser reader contains no source evidence");
  await screenshot(anonymous,"approved-reader");
  // Warm a second generated correction and ensure no change until human approval.
  await mode("correction");
  const g=await request(path+"/suggestions","POST",{baseVersion:3,requestId:randomUUID(),brief:"Synthetic correction",fields:["title","body"],sources:[]},auth);
  assert.equal(g.status,201);
  assert.equal((await request(path+"/suggestions/"+g.body.data.suggestionId+"/apply","POST",{expectedRevisionVersion:3,fields:["title","body"]},auth)).status,200);
  assert.equal((await post(id,"submit",4)).status,200);
  await publicSurfaces([discardedMarker,correctionMarker,privateSource,unsupportedMarker],"generated correction pending",generatedMarker);
  check(JSON.stringify((await jsonPublic("/"+id)).body.data)===JSON.stringify(approved),"live DTO exactly unchanged during generated correction");
  await mode("error");
  const unavailable=await request(path+"/suggestions","POST",{baseVersion:4,requestId:randomUUID(),brief:"Synthetic unavailable",fields:["body"],sources:[]},auth);
  check([429,502,503,504].includes(unavailable.status),"provider outage refuses generation without changing story");
  const returned=await post(id,"return",4,editorAuth,{reason:"Fixture correction requires manual rewrite."});assert.equal(returned.status,200);
  const finalMarker="NmdcManualCorrection"+generatedMarker;
  assert.equal((await save(id,4,{title:finalMarker,content:encodeURIComponent("<p>"+finalMarker+"</p>"),metaDescription:finalMarker})).status,200);
  assert.equal((await post(id,"submit",5)).status,200);
  await reviewHuman(e,id,5);
  await until(async()=> (await textOf(articlePath)).text.includes(finalMarker),"manual correction live with provider unavailable");
  const final=(await jsonPublic("/"+id)).body.data;
  check(final.title===finalMarker&&final.slug===approved.slug&&final.publishedAt===approved.publishedAt,"manual correction published while provider offline; original URL and date preserved");
  await publicSurfaces([discardedMarker,correctionMarker,privateSource,unsupportedMarker],"manual correction approved",finalMarker);
  check(!exceptions.length&&!unexpectedDialogs.length,"no uncaught browser runtime errors or unexpected dialogs");
  console.log("All AI publication safety checks passed.");
} finally {
  ws?.close();
  for(const child of [app,backend,publicApp,chrome]) if(child.pid) try{process.kill(-child.pid,"SIGTERM");}catch{}
  await sleep(500);
  await rm(profile,{recursive:true,force:true});
}
