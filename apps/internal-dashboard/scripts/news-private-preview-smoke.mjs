// Actual built dashboard + disposable local PostgreSQL API only.
// Build with VITE_API_URL=http://127.0.0.1:8185 and public/dashboard URL http://127.0.0.1:4185.
// Run with NODE_ENV=test RBAC_TEST_DATABASE=1 DATABASE_URL=<loopback preview50_* DB>,
// CHROME_BIN and RUNNER_TEMP. No live credentials or provider traffic.
import assert from "node:assert/strict";
import { openSync, closeSync } from "node:fs";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

assert.equal(process.env.NODE_ENV, "test");
assert.equal(process.env.RBAC_TEST_DATABASE, "1");
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, "127.0.0.1");
assert.match(db.pathname, /^\/preview50_[a-z0-9_]+$/);
const base = "http://127.0.0.1:4185", api = "http://127.0.0.1:8185";
const profile = await mkdtemp(join(tmpdir(), "preview50-chrome-"));
const output = process.env.RUNNER_TEMP || "/tmp";
await mkdir(output, {recursive:true});
const app = spawn("pnpm", ["--filter","internal-dashboard","preview","--host","127.0.0.1","--port","4185"], {stdio:"ignore",detached:true});
const backend = spawn("pnpm", ["--filter","backend-api","exec","node","--import","tsx","tests/news-private-preview-fixture.ts"], {stdio:["ignore","inherit","inherit"],detached:true});
const chrome = spawn(process.env.CHROME_BIN || "/usr/bin/google-chrome-stable", [
  "--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9288",`--user-data-dir=${profile}`,"about:blank"
], {stdio:"ignore",detached:true});
let ws, seq=0;
const pending = new Map(), dialogs = new Map(), exceptions = [], patchResponses = [], requests = [], reviewResponses=[], browserRequests=[];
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
  return {status:response.status,body:await response.json(),cookies:response.headers.getSetCookie(),headers:response.headers};
}
const state = async()=> (await request("/__preview50")).body;
const fault = async({failSave=false,failGet=false,slowGet=false,failQueue=false}={}) => request("/__preview50","POST",{failSave,failGet,slowGet,failQueue});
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
  await cdp("Network.setBlockedURLs",{urls:["http://localhost:*"]},sessionId);
  await cdp("Fetch.enable",{patterns:[{urlPattern:"https://*"}]},sessionId);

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
const publicBase="http://127.0.0.1:5173";
const assetHost="https://preview50.invalid/";
const fixtureImage=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#d7e4ef"/><circle cx="320" cy="155" r="78" fill="#325e83"/><text x="320" y="275" text-anchor="middle" font-family="sans-serif" font-size="28" fill="#173851">Synthetic preview artwork</text></svg>').toString("base64");
let publicApp;

async function runPublicBuild() {
  // Every run creates a different disposable database. Remove only this
  // checkout's generated Next data/build cache so old synthetic fixtures cannot
  // masquerade as the current published control at build time.
  await rm("apps/public-site/.next",{recursive:true,force:true});
  const env={...process.env,NODE_ENV:"production",NEXT_PUBLIC_API_URL:api,API_UPSTREAM_URL:api,
    NEXT_PUBLIC_PUBLIC_URL:publicBase,NEXT_PUBLIC_DASHBOARD_URL:base,DASHBOARD_UPSTREAM_URL:base,
    NEXT_PUBLIC_GOOGLE_CLIENT_ID:"test-client-id.apps.googleusercontent.test",
    NEXT_PUBLIC_CAPTCHA_ENABLED:"false",NEXT_PUBLIC_CAPTCHA_SITE_KEY:"test-captcha-site-key",REVALIDATE_SECRET:"synthetic-preview-revalidation-secret-53-only"};
  const buildLog=openSync(join(output,"public-build.log"),"w");
  const build=spawn("pnpm",["--filter","public-site","build"],{env,stdio:["ignore",buildLog,buildLog]});
  const result=await new Promise((resolve,reject)=>{build.on("error",reject);build.on("exit",resolve);});
  closeSync(buildLog);
  assert.equal(result,0,"Next production build");
  console.log("PASS public-site production build against actual synthetic API");
  publicApp=spawn("pnpm",["--filter","public-site","start"],{env,stdio:"ignore",detached:true});
  await until(async()=>(await fetch(publicBase)).ok,"Next production application",60000);
}
async function setCookies(s,cookies) {
  await cdp("Network.clearBrowserCookies",{},s);
  for(const cookie of cookies){
    const split=cookie.indexOf("=");
    await cdp("Network.setCookie",{name:cookie.slice(0,split),value:cookie.slice(split+1),url:base,path:"/",httpOnly:cookie.startsWith("dx_session="),sameSite:"Lax"},s);
  }
}
async function keyOn(s, selector, code="Enter", virtual=13) {
  await evaluate(s,`document.querySelector(${JSON.stringify(selector)}).focus()`);
  await key(s,code,virtual);
}
async function showRevision(s,version) {
  await until(()=>has(s,`Private preview of revision ${version}`).then(async value=>value||evaluate(s,`!!document.querySelector('article[aria-label="Private preview of revision ${version}"]')`)),"preview exact revision "+version);
}
const modalSelector='[role="dialog"]';
const navigatedError = err => /navigated or closed|execution context was destroyed|cannot find context|session closed|target closed/i.test(err.message);
async function duringNavigation(s, expression) {
  try { await evaluate(s,expression); }
  catch (err) { if (!navigatedError(err)) throw err; }
}
function safeEventCall(promise) {
  void promise.catch(err=>{if(!navigatedError(err)) exceptions.push(err.message);});
}
const previewArticle = (s)=>evaluate(s,`document.querySelector('article[aria-label^="Private preview of revision"]')?.innerText??""`);
const previewUrl=(id,v)=>`/api/v1/admin/news/${id}/revisions/${v}/preview`;
const storyPath=id=>`/api/v1/admin/news/${id}`;

try {
  await until(async()=>(await fetch(api+"/__preview50")).ok,"synthetic API");
  await until(async()=>(await fetch(base+"/dashboard/")).ok,"Vite");
  await until(async()=>(await fetch("http://127.0.0.1:9288/json/version")).ok,"Chrome");
  const version=await(await fetch("http://127.0.0.1:9288/json/version")).json();
  console.log("Browser "+version.Browser);
  ws=new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
  ws.addEventListener("message",event=>{
    const msg=JSON.parse(event.data);
    if(msg.method==="Fetch.requestPaused"){
      const url=msg.params.request.url;
      if(url.startsWith(assetHost)&&!url.includes("missing")) safeEventCall(cdp("Fetch.fulfillRequest",{requestId:msg.params.requestId,responseCode:200,responseHeaders:[{name:"Content-Type",value:"image/svg+xml"}],body:fixtureImage},msg.sessionId));
      else safeEventCall(cdp("Fetch.failRequest",{requestId:msg.params.requestId,errorReason:"BlockedByClient"},msg.sessionId));
    }
    if(msg.method==="Network.requestWillBeSent") browserRequests.push({session:msg.sessionId,url:msg.params.request.url,headers:msg.params.request.headers});
    if(msg.method==="Page.javascriptDialogOpening"){
      const accept=dialogs.get(msg.sessionId)??false;dialogs.delete(msg.sessionId);
      safeEventCall(cdp("Page.handleJavaScriptDialog",{accept},msg.sessionId));
    }
    if(msg.method==="Runtime.exceptionThrown") exceptions.push(msg.params.exceptionDetails?.exception?.description??msg.params.exceptionDetails?.text);
    const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);if(msg.error)p.reject(Error(msg.error.message));else p.resolve(msg.result);
  });
  const {credentials,categoryId}=await state();
  const staffCookies=await login(credentials[0]), publisherCookies=await login(credentials[1]), otherCookies=await login(credentials[2]);
  const staffAuth=staffCookies.join("; "),publisherAuth=publisherCookies.join("; "), otherAuth=otherCookies.join("; ");
  const staff=await openSession(staffCookies), other=await openSession(otherCookies);
  const unique=String(Date.now()), marker="PRIVATE_BODY_"+unique, latestMarker="PRIVATE_LATEST_"+unique, unsaved="UNSAVED_ONLY_"+unique;
  const gallery=[{url:assetHost+"gallery.svg",altText:"Synthetic gallery alt",caption:"Gallery caption fixture",credit:"Fixture credit"}];
  const first=await request("/api/v1/admin/news","POST",{
    title:"Private synthetic draft "+unique,author:"Synthetic reporter",categoryId,
    thumbnailUrl:assetHost+"cover.svg",thumbnailAltText:"Synthetic cover alt",
    content:encodeURIComponent(`<p>${marker} <strong>50% saved</strong><a href="https://example.test/tracker">Safe link text</a></p><h1>Reader heading</h1><table><tbody><tr><th scope="col">Sample</th></tr><tr><td>Table cell fixture</td></tr></tbody></table><img src="${assetHost}inline.svg" alt="Inline fixture" onerror="alert(1)"><script>alert("bad")</script>`),
    metaDescription:"Private saved first description",gallery
  },staffAuth);
  assert.equal(first.status,201,JSON.stringify(first.body));
  const id=first.body.data.id,draftSlug=first.body.data.slug;
  const second=await request(storyPath(id),"PUT",{expectedRevisionVersion:1,title:"Private synthetic second draft",
    thumbnailUrl:null,thumbnailAltText:null,gallery:[],content:`<p>${latestMarker}</p>`,metaDescription:"Private saved second description"},staffAuth);
  assert.equal(second.status,200,JSON.stringify(second.body));
  const published=await request("/api/v1/admin/news","POST",{title:"Approved synthetic preview control "+unique,author:"Synthetic editor",categoryId,thumbnailUrl:assetHost+"public.svg",thumbnailAltText:"Public fixture cover",content:"<p>PUBLIC_APPROVED_CONTROL</p>",metaDescription:"Public approved summary"},publisherAuth);
  assert.equal(published.status,201,JSON.stringify(published.body));
  const publicId=published.body.data.id, publicSlug=published.body.data.slug;
  assert.equal((await request(storyPath(publicId)+"/submit","POST",{newsId:publicId,version:1},publisherAuth)).status,200);
  assert.equal((await request(storyPath(publicId)+"/approve","POST",{newsId:publicId,version:1},publisherAuth)).status,200);
  await until(async()=>(await state()).revalidations>0,"synthetic approval revalidation");
  const hiddenCorrection="UNPUBLISHED_CORRECTION_"+unique;
  const correction=await request(storyPath(publicId),"PUT",{title:"Synthetic private correction",content:`<p>${hiddenCorrection}</p>`,expectedRevisionVersion:1},publisherAuth);
  assert.equal(correction.status,200);
  await runPublicBuild();
  const publicBefore=await fetch(publicBase+"/news/"+publicSlug);
  const publicBeforeHtml=await publicBefore.text();
  console.log("Public initial reader cache:",publicBefore.headers.get("x-nextjs-cache")??"not advertised");
  check(publicBefore.ok&&publicBeforeHtml.includes("PUBLIC_APPROVED_CONTROL")&&!publicBeforeHtml.includes(hiddenCorrection),"Next actual approved reader/cache has only the published version");
  const sitemapBefore=await(await fetch(publicBase+"/sitemap.xml")).text();
  check(sitemapBefore.includes(publicSlug)&&!sitemapBefore.includes(draftSlug),"actual sitemap includes approved control and excludes private draft");

  const direct=await request(previewUrl(id,1),"GET",undefined,staffAuth);
  check(direct.status===200&&direct.body.data.version===1&&direct.body.data.content.includes(marker)&&!direct.body.data.content.includes(latestMarker),"private API returns exact historical revision, not current draft");
  check(/private.*no-store/.test(direct.headers.get("cache-control")??"")&&/noindex.*nofollow/.test(direct.headers.get("x-robots-tag")??""),"private API no-store/noindex");
  for(const [auth,code] of [[undefined,401],[otherAuth,403]]) {
    const denied=await request(previewUrl(id,1),"GET",undefined,auth);
    check(denied.status===code&&/no-store/.test(denied.headers.get("cache-control")??"")&&!JSON.stringify(denied.body).includes(marker),"private API denies "+code+" without article data, no-store");
  }
  const proxied=await fetch(publicBase+previewUrl(id,1));
  check(proxied.status===401&&/no-store/.test(proxied.headers.get("cache-control")??"")&&!(await proxied.text()).includes(marker),"public-origin proxy cannot expose anonymous private preview");
  const missing=await request(previewUrl(id,99),"GET",undefined,staffAuth);
  check(missing.status===404&&/no-store/.test(missing.headers.get("cache-control")??""),"missing exact revision returns 404 no-store");
  const before=(await state()).revalidations;

  await edit(staff,id);
  await field(staff,"Title","Unsaved title "+unique);
  await field(staff,"Meta Description","Unsaved metadata");
  await evaluate(staff,'document.querySelector(".ql-editor").focus()');
  await cdp("Input.insertText",{text:unsaved},staff);
  await until(async()=> (await content(staff)).includes(unsaved),"unsaved editor content");
  const editorUrl=await evaluate(staff,"location.href");
  const networkStart=browserRequests.length;
  await click(staff,"Preview saved revision");
  await showRevision(staff,2);
  const latest=await previewArticle(staff);
  check(latest.includes(latestMarker)&&!latest.includes(unsaved)&&!latest.includes("Unsaved title"),"current saved preview excludes unsaved title/content");
  check(latest.includes("No cover image available"),"missing cover shows graceful placeholder");
  check(await evaluate(staff,'new URL(location.href).searchParams.get("previewVersion")==="2"'),"preview uses private dashboard history parameter");
  await field(staff,"Revision number","1");
  await click(staff,"Load revision");
  await showRevision(staff,1);
  await until(()=>evaluate(staff,`(()=>{const article=document.querySelector('article[aria-label^="Private preview"]');return article?.querySelector('img[alt="Synthetic cover alt"]')?.naturalWidth>0&&article?.querySelector('img[alt="Inline fixture"]')?.naturalWidth>0&&article?.querySelector('img[alt="Synthetic gallery alt"]')?.naturalWidth>0})()`),"cover, inline and gallery images rendered from intercepted fixture");
  const historical=await previewArticle(staff);
  check(historical.includes(marker)&&historical.includes("Table cell fixture")&&historical.includes("Gallery caption fixture")&&historical.includes("Private saved first description"),"historical metadata, content, table and gallery faithfully rendered");
  check(await evaluate(staff,`(()=>{const a=document.querySelector('article[aria-label^="Private preview"]');return !!a.querySelector("table th[scope=col]")&&!a.querySelector("script, [onerror], a[href]")&&[...a.querySelectorAll("img")].every(i=>i.referrerPolicy==="no-referrer")})()`),"preview keeps semantic table and blocks script/event handlers, public link navigation and referrer");
  check(await evaluate(staff,`!JSON.stringify(localStorage).includes(${JSON.stringify(marker)})&&!JSON.stringify(sessionStorage).includes(${JSON.stringify(marker)})`),"private marker is absent from browser local/session storage");
  check(!browserRequests.slice(networkStart).some(x=>x.session===staff&&x.url.includes("/api/v1/public/")),"private preview makes zero public news or public metrics requests");
  check((await state()).revalidations===before,"private preview triggers no public revalidation");
  await sleep(350);
  await screenshot(staff,"private-preview-desktop");
  await cdp("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false},staff);
  await evaluate(staff,`document.querySelector('article[aria-label^="Private preview"] table').scrollIntoView({block:"center"})`);
  await screenshot(staff,"private-preview-mobile");
  // Browser Back must close modal without unmounting React Hook Form.
  await evaluate(staff,"history.back()");
  await until(async()=>!(await evaluate(staff,'!!document.querySelector(\'article[aria-label^="Private preview"]\')'))&&(await evaluate(staff,"location.href"))===editorUrl,"browser Back closes preview");
  check(await title(staff)==="Unsaved title "+unique&&await meta(staff)==="Unsaved metadata"&&(await content(staff)).includes(unsaved),"signed-in browser Back preserves unsaved title, meta, and body");
  await until(()=>evaluate(staff,'document.activeElement?.id==="news-preview-saved"'),"focus restored to preview button");
  check(true,"keyboard focus restored after browser Back");
  await click(staff,"Preview saved revision");
  await showRevision(staff,2);
  await field(staff,"Revision number","99");
  await click(staff,"Load revision");
  await until(()=>has(staff,"News revision not found"),"missing preview UI");
  check(!await evaluate(staff,'!!document.querySelector(\'article[aria-label^="Private preview"]\')'),"missing revision never falls back to latest or stale private content");
  await field(staff,"Revision number","1");
  const control=await request("/__preview50","POST",{failPreview:true});
  assert.equal(control.status,200);
  await click(staff,"Load revision");
  await until(()=>has(staff,"Synthetic preview load failure"),"preview failure state");
  await request("/__preview50","POST",{failPreview:false});
  await click(staff,"Retry preview");
  await showRevision(staff,1);
  check((await previewArticle(staff)).includes(marker),"preview retries exact selected version after failure");
  await evaluate(staff,`[...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent.trim()==="Return to editor").focus()`);
  await key(staff,"Enter",13);
  await until(async()=>!(await evaluate(staff,'!!document.querySelector(\'article[aria-label^="Private preview"]\')')),"explicit keyboard close");
  check(await title(staff)==="Unsaved title "+unique&&(await content(staff)).includes(unsaved),"keyboard return preserves unsaved draft");
  // Unauthorized staff in a separate browser context may not open preview.
  await navigate(other,`/dashboard/news/${id}/edit?previewVersion=1`);
  await until(()=>has(other,"Forbidden"),"unauthorized dashboard route");
  check(!(await has(other,marker)),"unauthorized dashboard route shows no private marker");
  // Session sign-out in the original editor context: discard private DOM on
  // revalidation, then exercise browser history and a different staff login.
  await click(staff,"Preview saved revision");
  await showRevision(staff,2);
  const logoutStatus=await evaluate(staff,`fetch(${JSON.stringify(api+"/api/v1/auth/logout")},{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:"{}"}).then(r=>r.status)`);
  check(logoutStatus===200||logoutStatus===204,"actual same-browser session signed out");
  await duringNavigation(staff,'window.dispatchEvent(new Event("focus"));document.dispatchEvent(new Event("visibilitychange"))');
  await until(async()=>!(await has(staff,latestMarker))&&!await evaluate(staff,'!!document.querySelector(\'article[aria-label^="Private preview"]\')'),"signed-out preview cleared");
  await until(()=>evaluate(staff,'location.pathname.includes("/auth/login")'),"redirect after sign out");
  await duringNavigation(staff,"history.back()");
  // Repeated visible DOM checks during restoration, not only a final 401.
  let privateFlash=false;
  for(let n=0;n<15;n++){
    try { if(await has(staff,marker)||await has(staff,latestMarker)) privateFlash=true; }
    catch(err){ if(!navigatedError(err)) throw err; }
    await sleep(50);
  }
  check(!privateFlash&&!await has(staff,marker)&&!await has(staff,latestMarker),"same-tab browser Back after logout cannot restore private marker");
  const freshOtherCookies=await login(credentials[2]);
  await setCookies(staff,freshOtherCookies);
  await navigate(staff,`/dashboard/news/${id}/edit?previewVersion=1`);
  await until(()=>has(staff,"Forbidden"),"different staff session denied");
  check(!await has(staff,marker)&&!await has(staff,latestMarker)&&!await has(staff,unsaved),"different staff session inherits no prior private preview or editor state");
  // Public API/Next positive controls after the entire preview workflow.
  const publicSearch=await request("/api/v1/public/news?q="+encodeURIComponent("Private synthetic second draft"));
  check(publicSearch.status===200&&publicSearch.body.meta.total===0,"public search API excludes current private title");
  check((await request("/api/v1/public/news?q="+encodeURIComponent(marker))).body.meta.total===0,"public search API excludes historical private body marker");
  const publicSearchPage=await fetch(publicBase+"/news?q="+encodeURIComponent("Private synthetic second draft"));
  const searchHtml=await publicSearchPage.text();
  check(publicSearchPage.ok&&searchHtml.includes("No published news found.")&&!searchHtml.includes(draftSlug),"actual Next public search results exclude private story");
  const publicAfter=await fetch(publicBase+"/news/"+publicSlug);
  const afterHtml=await publicAfter.text();
  console.log("Public reader cache after preview:",publicAfter.headers.get("x-nextjs-cache")??"not advertised");
  check(publicAfter.ok&&afterHtml.includes("PUBLIC_APPROVED_CONTROL")&&!afterHtml.includes(hiddenCorrection)&&!afterHtml.includes(marker),"actual public reader cache remains approved-only after preview");
  const privatePage=await fetch(publicBase+"/news/"+draftSlug);
  check(privatePage.status===404&&!(await privatePage.text()).includes(marker),"Next public draft article is 404 without private body");
  const sitemap=await(await fetch(publicBase+"/sitemap.xml")).text();
  check(sitemap.includes(publicSlug)&&!sitemap.includes(draftSlug),"actual sitemap remains approved-only");
  const home=await(await fetch(publicBase)).text();
  check(!home.includes(marker)&&!home.includes(hiddenCorrection),"public homepage excludes draft markers");
  // Issue #53: real editorial controls and real Next cache invalidation.
  await request("/__preview50","POST",{enableRealRevalidation:true});
  const baseline=await state();
  const initial=(await request("/api/v1/public/news/"+publicId)).body.data;
  const readerUrl=publicBase+"/news/"+publicSlug;
  const correctionWriterCookies=await login(credentials[0]);
  const writerAuth=correctionWriterCookies.join("; ");
  const writer=await openSession(correctionWriterCookies,390,844);
  const editor=await openSession(publisherCookies,390,844);
  await cdp("Page.bringToFront",{},writer);
  await edit(writer,publicId);
  const checkbox='input[aria-label="Material correction"]';
  check(await evaluate(writer,`!!document.querySelector(${JSON.stringify(checkbox)})&&!document.querySelector(${JSON.stringify(checkbox)}).checked`),"new proposal starts with unselected material marker");
  await evaluate(writer,`document.querySelector(${JSON.stringify(checkbox)}).click()`);
  await until(()=>evaluate(writer,`!!document.querySelector('textarea[aria-label="Public correction note"]')`),"conditional public note appears");
  await click(writer,"Save As Draft");
  const waitVersion=async(v,stateName)=>until(async()=>{
    const r=await request(storyPath(publicId),"GET",undefined,writerAuth);
    return r.body.data?.revisionVersion===v&&r.body.data?.reviewState===stateName;
  },`working revision ${v} ${stateName}`);
  await waitVersion(3,"DRAFT");
  await edit(writer,publicId);
  await click(writer,"Submit for review");
  await until(()=>has(writer,"A public correction note is required"),"missing correction note validation");
  check((await request(storyPath(publicId),"GET",undefined,writerAuth)).body.data.reviewState==="DRAFT","material draft saves but cannot submit without note");
  check(await evaluate(writer,`document.querySelector('textarea[aria-label="Public correction note"]').getAttribute("aria-invalid")==="true"`),"public note error is linked to input");
  await evaluate(writer,`document.querySelector('textarea[aria-label="Public correction note"]').scrollIntoView({block:"center",behavior:"instant"})`);
  await screenshot(writer,"correction-required-note-mobile");
  const rejectedNote="Rejected proposed correction "+unique, privateReason="Private review feedback "+unique;
  await field(writer,"Public correction note",rejectedNote);
  await field(writer,"Title","Submitted staged correction "+unique);
  await field(writer,"Meta Description","Proposed correction summary "+unique);
  await click(writer,"Save As Draft");
  await waitVersion(4,"DRAFT");
  await edit(writer,publicId);
  await click(writer,"Submit for review");
  await waitVersion(4,"SUBMITTED");
  await cdp("Page.bringToFront",{},editor);
  await edit(editor,publicId);
  await until(()=>has(editor,"Public correction note (proposed)"),"editorial snapshot proposed note");
  check(await has(editor,rejectedNote)&&await has(editor,"Private reviewer feedback; never published as a correction note"),"editor sees proposed note distinct from private comments");
  await click(editor,"Preview saved revision");
  await showRevision(editor,4);
  check((await previewArticle(editor)).includes(rejectedNote),"private preview shows exact proposed correction note");
  await evaluate(editor,`[...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent.trim()==="Return to editor").click()`);
  await until(async()=>!await evaluate(editor,`!!document.querySelector('article[aria-label^="Private preview"]')`),"close correction preview");
  await field(editor,"Return explanation",privateReason);
  await click(editor,"Return for changes");
  await waitVersion(4,"RETURNED");
  const returnedHtml=await(await fetch(readerUrl)).text();
  check(returnedHtml.includes("PUBLIC_APPROVED_CONTROL")&&!returnedHtml.includes(rejectedNote)&&!returnedHtml.includes(privateReason),"real cached reader remains old after correction return");
  check((await state()).revalidations===baseline.revalidations,"draft, submit, preview and return do not invalidate public cache");
  const newTitle="Verified corrected title "+unique, newSummary="Verified corrected summary "+unique, note="Verified public note <not markup> "+unique;
  await cdp("Page.bringToFront",{},writer);
  await edit(writer,publicId);
  check(await has(writer,privateReason),"reporter sees private feedback separately");
  await field(writer,"Title",newTitle);await field(writer,"Meta Description",newSummary);await field(writer,"Public correction note",note);
  await evaluate(writer,'document.querySelector(".ql-editor").focus()');
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"a",code:"KeyA",modifiers:2,windowsVirtualKeyCode:65},writer);
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"a",code:"KeyA",modifiers:2,windowsVirtualKeyCode:65},writer);
  await cdp("Input.insertText",{text:"Verified corrected article body "+unique},writer);
  await until(()=>content(writer).then(v=>v.includes("Verified corrected article body")),"corrected article editor body");
  await click(writer,"Save As Draft");await waitVersion(5,"DRAFT");
  await edit(writer,publicId);await click(writer,"Submit for review");await waitVersion(5,"SUBMITTED");
  const pendingHtml=await(await fetch(readerUrl)).text();
  check(pendingHtml.includes("PUBLIC_APPROVED_CONTROL")&&!pendingHtml.includes("Verified public note"),"reader stays old before exact human approval");
  await cdp("Page.bringToFront",{},editor);
  await edit(editor,publicId);
  await until(()=>has(editor,note),"verified proposed public note displayed");
  await evaluate(editor,`document.querySelector('[aria-label="Saved revision snapshot"]').scrollIntoView({block:"start",behavior:"instant"})`);
  await screenshot(editor,"correction-review-mobile");
  await click(editor,"Approve and publish");
  await until(()=>has(editor,"Approve and publish now"),"human approval confirmation");
  await evaluate(editor,`[...document.querySelectorAll('[role="alertdialog"] button')].find(b=>b.textContent.trim()==="Approve and publish now").click()`);
  await waitVersion(5,"APPROVED");
  await until(async()=>(await state()).forwardedRevalidations===baseline.forwardedRevalidations+1,"actual Next revalidation received");
  const approved=(await request("/api/v1/public/news/"+publicId)).body.data;
  check(approved.slug===initial.slug&&approved.publishedAt===initial.publishedAt&&approved.updatedAt>initial.updatedAt,"approval preserves original slug/date and advances modified timestamp");
  const normalizedBody=decodeURIComponent(approved.content).replace(/\u00a0|&nbsp;|&#160;/g," ");
  check(approved.title===newTitle&&approved.metaDescription===newSummary&&normalizedBody.includes("Verified corrected article body")&&approved.correctionNote===note,"approved public DTO atomically exposes body, summary, title and correction note");
  check(approved.publishedCorrections.length===1&&approved.publishedCorrections[0].note===note&&approved.publishedCorrections[0].publishedAt===approved.updatedAt,"released note timestamp is the exact approval date");
  let updatedResponse, updatedHtml;
  await until(async()=>{
    updatedResponse=await fetch(readerUrl);updatedHtml=await updatedResponse.text();
    return updatedHtml.includes("Verified public note")&&updatedHtml.includes(newSummary)&&updatedHtml.replace(/\u00a0|&nbsp;|&#160;/g," ").includes("Verified corrected article body");
  },"actual Next cached article updates after tag revalidation",60000);
  console.log("Reader cache after approved correction:",updatedResponse.headers.get("x-nextjs-cache")??"not advertised");
  check(updatedResponse.ok&&!updatedHtml.includes(rejectedNote)&&!updatedHtml.includes(privateReason),"actual public correction page excludes returned note and private reviewer feedback");
  const reader=await openSession([],390,844);
  await cdp("Page.navigate",{url:readerUrl},reader);
  await until(()=>has(reader,note),"public correction note rendered as text");
  const publicDom=await evaluate(reader,`(()=>{const item=JSON.parse([...document.querySelectorAll('script[type="application/ld+json"]')].find(s=>s.textContent.includes("NewsArticle")).textContent);return {published:item.datePublished,modified:item.dateModified,url:item.url,description:item.description,metaDescription:document.querySelector('meta[name="description"]')?.content,ogDescription:document.querySelector('meta[property="og:description"]')?.content,canonical:document.querySelector('link[rel="canonical"]').href,visible:!!document.querySelector('[aria-labelledby="article-corrections"] time'),times:[...document.querySelectorAll("article header time")].map(t=>t.dateTime),hasMarkup:!!document.querySelector("not"),text:document.querySelector('[aria-labelledby="article-corrections"]').innerText}})()`);
  check(publicDom.published===initial.publishedAt&&publicDom.modified===approved.updatedAt&&publicDom.times.includes(initial.publishedAt)&&publicDom.times.includes(approved.updatedAt)&&publicDom.visible,"visible published/updated dates, dated correction and JSON-LD use the correct timestamps");
  check(publicDom.url===readerUrl&&publicDom.canonical===readerUrl&&publicDom.description===newSummary&&publicDom.metaDescription===newSummary&&publicDom.ogDescription===newSummary&&!publicDom.hasMarkup&&publicDom.text.includes(note),"canonical unchanged, metadata updated and correction note is plain escaped text");
  await evaluate(reader,`document.querySelector('[aria-labelledby="article-corrections"]').scrollIntoView({block:"center",behavior:"instant"})`);
  await until(()=>evaluate(reader,`(()=>{const section=document.querySelector('[aria-labelledby="article-corrections"]');const item=section.querySelector("li");const rect=section.getBoundingClientRect();return Number(getComputedStyle(section).opacity)>.99&&Number(getComputedStyle(item).opacity)>.99&&rect.top>=0&&rect.bottom<=innerHeight})()`),"correction notice fully visible after page reveal animation");
  // IntersectionObserver may apply reveal classes asynchronously, so
  // inspect after the normal reveal duration too. Critical notices must
  // remain visible rather than fade in later.
  await sleep(900);
  check(await evaluate(reader,`(()=>{const s=document.querySelector('[aria-labelledby="article-corrections"]');const li=s.querySelector("li");return Number(getComputedStyle(s).opacity)>.99&&Number(getComputedStyle(li).opacity)>.99&&getComputedStyle(s).animationName==="none"&&getComputedStyle(li).animationName==="none"})()`),"public correction notice is fully visible on mobile without reveal animation");
  await screenshot(reader,"reader-correction-mobile");
  const publicList=await(await fetch(publicBase+"/news?q="+encodeURIComponent(newSummary))).text();
  check(publicList.includes(newTitle)&&publicList.includes(newSummary),"actual public news list reflects approved title and summary");
  let sitemapCorrected;
  await until(async()=>{sitemapCorrected=await(await fetch(publicBase+"/sitemap.xml")).text();return sitemapCorrected.includes(new Date(approved.updatedAt).toISOString());},"sitemap refreshed to approved correction");
  check(sitemapCorrected.includes(publicSlug),"sitemap uses original slug and updated date");
  await until(()=>evaluate(editor,`!document.querySelector(${JSON.stringify(checkbox)})?.checked`),"next proposal resets previously approved marker");
  check(await evaluate(editor,`!document.querySelector('textarea[aria-label="Public correction note"]')`),"approved note is not copied as a new material correction");
  // Issue #54: explicit version-pinned withdrawal, including real public caches
  // and an existing selected homepage lead. A newer submitted working copy
  // must survive withdrawal as a new recoverable draft with its note intact.
  const otherPublished=await request("/api/v1/admin/news","POST",{title:"Newer live control "+unique,author:"Synthetic editor",categoryId,
    thumbnailUrl:assetHost+"public.svg",thumbnailAltText:"Control cover",content:"<p>Other public article</p>",metaDescription:"Other public article summary"},publisherAuth);
  assert.equal(otherPublished.status,201,JSON.stringify(otherPublished.body));
  const otherId=otherPublished.body.data.id;
  const beforeLead=(await state()).forwardedRevalidations;
  assert.equal((await request(storyPath(otherId)+"/submit","POST",{newsId:otherId,version:1},publisherAuth)).status,200);
  assert.equal((await request(storyPath(otherId)+"/approve","POST",{newsId:otherId,version:1},publisherAuth)).status,200);
  await until(async()=>(await state()).forwardedRevalidations===beforeLead+1,"other live control cached");
  assert.equal((await request("/api/v1/admin/news/lead","POST",{newsId:publicId},publisherAuth)).status,200);
  await until(async()=>(await state()).forwardedRevalidations===beforeLead+2,"selected homepage lead cache revalidated");
  const selected=(await request("/api/v1/public/news/lead")).body.data;
  check(selected.id===publicId,"explicit homepage lead is the corrected story");
  const urlId=publicBase+"/news/"+publicId;
  const warmPages=await Promise.all([fetch(readerUrl),fetch(urlId),fetch(publicBase),fetch(publicBase+"/sitemap.xml")]);
  const warmHtml=await Promise.all(warmPages.map(r=>r.text()));
  check(warmPages.every(r=>r.ok)&&warmHtml[0].includes(newTitle)&&warmHtml[1].includes(newTitle)&&warmHtml[2].includes(newTitle)&&warmHtml[3].includes(publicSlug),"both actual reader routes, home and sitemap contain selected live story before withdrawal");
  const pendingTitle="Saved withdrawal working title "+unique, pendingNote="Pending republication note "+unique;
  const pendingVersion=await request(storyPath(publicId),"PATCH",{expectedRevisionVersion:5,title:pendingTitle,content:"<p>Saved recoverable working content</p>",
    metaDescription:"Saved republication summary",materialCorrection:true,correctionNote:pendingNote},writerAuth);
  assert.equal(pendingVersion.status,200,JSON.stringify(pendingVersion.body));
  assert.equal((await request(storyPath(publicId)+"/submit","POST",{newsId:publicId,version:6},writerAuth)).status,200);
  const withdrawalRequest={newsId:publicId,expectedRevisionVersion:6,expectedLiveRevisionVersion:5};
  const withdrawPath=storyPath(publicId)+"/withdraw";
  const beforeWithdraw=(await state()).revalidations;
  await cdp("Page.bringToFront",{},writer);await edit(writer,publicId);
  check(!await evaluate(writer,`!!${button("Withdraw")}`),"reporter cannot see withdrawal button");
  check((await request(withdrawPath,"POST",withdrawalRequest,writerAuth)).status===403,"direct reporter withdrawal denied");
  for(const bad of [{...withdrawalRequest,expectedRevisionVersion:5},{...withdrawalRequest,expectedLiveRevisionVersion:4}]){
    check((await request(withdrawPath,"POST",bad,publisherAuth)).status===409,"stale exact version rejected by backend");
  }
  check((await request(storyPath(publicId),"PATCH",{expectedRevisionVersion:6,publicationStatus:"DRAFT"},publisherAuth)).status===403,"legacy draft status cannot withdraw live content");
  await cdp("Page.bringToFront",{},editor);await edit(editor,publicId);
  await until(()=>enabled(editor,"Withdraw"),"editor withdrawal action enabled");
  await field(editor,"Title","Unsaved unrelated edit");
  check(!await enabled(editor,"Withdraw")&&await has(editor,"Save or discard your unsaved edits before withdrawing"),"withdrawal does not discard unsaved editor changes");
  // Deliberately discard the test-only unsaved edit and reopen the persisted
  // working revision. Reverting the text alone need not clear all form dirtiness.
  dialogs.set(editor,true);
  await edit(editor,publicId);
  await until(()=>enabled(editor,"Withdraw"),"reopened saved working revision");
  const requestsBefore=browserRequests.filter(x=>x.session===editor&&x.url.endsWith("/withdraw")).length;
  await click(editor,"Withdraw");
  await until(()=>has(editor,"Withdraw public copy"),"explicit withdrawal confirmation");
  await sleep(350);
  const dialogCopy=await evaluate(editor,'document.querySelector("[role=alertdialog]").innerText');
  check(dialogCopy.includes(newTitle)&&dialogCopy.includes("live revision 5")&&dialogCopy.includes("working revision 6"),"confirmation pins exact public title/live version and recoverable working revision");
  check(await evaluate(editor,'document.activeElement?.textContent.trim()!=="Withdraw public copy"'),"withdrawal confirmation does not preselect destructive action");
  await screenshot(editor,"withdraw-confirm-mobile");
  await evaluate(editor,`[...document.querySelectorAll('[role="alertdialog"] button')].find(b=>b.textContent.trim()==="Keep published").focus()`);
  await key(editor,"Enter",13);
  await until(()=>evaluate(editor,'!document.querySelector("[role=alertdialog]")'),"cancel withdrawal confirmation");
  check(browserRequests.filter(x=>x.session===editor&&x.url.endsWith("/withdraw")).length===requestsBefore,"cancel sends no withdrawal API request");
  check((await state()).revalidations===beforeWithdraw&&(await request("/api/v1/public/news/"+publicId)).status===200,"cancel and rejected actions leave story public, no cache invalidation");
  await click(editor,"Withdraw");
  await until(()=>has(editor,"Withdraw public copy"),"reopen withdrawal confirmation");
  await evaluate(editor,`[...document.querySelectorAll('[role="alertdialog"] button')].find(b=>b.textContent.trim()==="Withdraw public copy").focus()`);
  await key(editor,"Enter",13);
  await waitVersion(7,"DRAFT");
  await until(async()=>(await state()).forwardedRevalidations===beforeLead+3,"actual Next withdrawal revalidation received");
  const draftAfter=(await request(storyPath(publicId),"GET",undefined,publisherAuth)).body.data;
  check(draftAfter.title===pendingTitle&&draftAfter.correctionNote===pendingNote&&draftAfter.content.includes("Saved recoverable working content")&&draftAfter.liveSnapshot===null,"withdraw copies saved working revision into a recoverable private draft without discarding proposed correction");
  const publicReads=await Promise.all([
    request("/api/v1/public/news/"+publicId),
    request("/api/v1/public/news/slug/"+publicSlug),
    request("/api/v1/public/news?q="+encodeURIComponent(newSummary)),
    request("/api/v1/public/news?categoryId="+categoryId),
    request("/api/v1/public/news/lead"),
    request("/api/v1/admin/news/lead","GET",undefined,publisherAuth),
  ]);
  check(publicReads[0].status===404&&publicReads[1].status===404&&publicReads[2].body.meta.total===0&&
        !publicReads[3].body.data.some(x=>x.id===publicId)&&publicReads[4].body.data===null&&publicReads[5].body.data===null,"API ID and slug 404, search/category exclude and both lead reads clear");
  let coldPages;
  await until(async()=>{
    coldPages=await Promise.all([fetch(readerUrl),fetch(urlId)]);
    return coldPages.every(r=>r.status===404);
  },"cached Next ID and slug routes now both 404",60000);
  check(coldPages.every(r=>r.status===404),"actual cached reader URLs are both withdrawn");
  const routes=[publicBase,publicBase+"/news?q="+encodeURIComponent(newSummary),publicBase+"/section/"+approved.category.slug,publicBase+"/sitemap.xml"];
  let withoutHtml;
  await until(async()=>{
    withoutHtml=await Promise.all(routes.map(async url=>(await fetch(url)).text()));
    return withoutHtml.every(html=>!html.includes(publicSlug)&&!html.includes(newTitle)&&!html.includes(note));
  },"home search section sitemap clear withdrawn story",60000);
  check(withoutHtml.every(html=>!html.includes(publicSlug)&&!html.includes(newTitle)),"actual homepage, search, section and sitemap exclude withdrawn article");
  await cdp("Page.navigate",{url:readerUrl},reader);
  await until(()=>has(reader,"Page not found"),"withdrawn reader not-found page");
  await screenshot(reader,"withdrawn-reader-404-mobile");
  const withdrawnHistory=(await request(storyPath(publicId)+"/history","GET",undefined,publisherAuth)).body.data;
  check(withdrawnHistory.filter(x=>x.kind==="WITHDRAWN").length===1&&withdrawnHistory.find(x=>x.kind==="WITHDRAWN").version===5,"one immutable audit event references actual former live version");
  await cdp("Page.bringToFront",{},writer);await edit(writer,publicId);
  check(await title(writer)===pendingTitle&&await evaluate(writer,`document.querySelector('textarea[aria-label="Public correction note"]').value===${JSON.stringify(pendingNote)}`),"reporter can recover saved proposal after withdrawal");
  check(await has(writer,"Revision 7 · Draft"),"withdrawal requires a new reviewed version");
  await click(writer,"Submit for review");await waitVersion(7,"SUBMITTED");
  await cdp("Page.bringToFront",{},editor);await edit(editor,publicId);
  await click(editor,"Approve and publish");
  await until(()=>has(editor,"Approve and publish now"),"controlled human republication confirmation");
  await evaluate(editor,`[...document.querySelectorAll('[role="alertdialog"] button')].find(b=>b.textContent.trim()==="Approve and publish now").click()`);
  await waitVersion(7,"APPROVED");
  await until(async()=>(await state()).forwardedRevalidations===beforeLead+4,"republish invalidates actual Next cache");
  const republished=(await request("/api/v1/public/news/"+publicId)).body.data;
  check(republished.id===initial.id&&republished.slug===initial.slug&&republished.publishedAt===initial.publishedAt&&republished.title===pendingTitle,"controlled republication preserves identity, slug, first date and exact reviewed working title");
  check(republished.publishedCorrections.length===2&&republished.publishedCorrections[0].note===pendingNote&&republished.publishedCorrections[1].note===note,"prior public correction remains and new release has its own note");
  check((await request("/api/v1/public/news/lead")).body.data===null,"former selected lead does not automatically resurrect");
  const republishedHistory=(await request(storyPath(publicId)+"/history","GET",undefined,publisherAuth)).body.data;
  check(republishedHistory.filter(x=>x.kind==="REPUBLISHED").length===1&&republishedHistory.find(x=>x.kind==="REPUBLISHED").version===7,"one immutable republication event references exact reviewed version");
  const listAfter=(await request("/api/v1/public/news?categoryId="+categoryId)).body.data;
  check(listAfter.filter(x=>x.id===publicId).length===1,"public list has no duplicate article after republication");
  await until(async()=>{const r=await fetch(readerUrl);return r.ok&&(await r.text()).includes(pendingTitle)},"original Next slug resolves corrected republication",60000);
  await until(async()=>{const r=await fetch(urlId);return r.ok&&(await r.text()).includes(pendingTitle)},"legacy numeric route resolves same republication",60000);
  await until(async()=>(await(await fetch(publicBase+"/sitemap.xml")).text()).includes(publicSlug),"sitemap restored original canonical slug",60000);
  check(true,"same Next routes and sitemap recover after explicit republication");
  await cdp("Page.navigate",{url:readerUrl},reader);
  await until(()=>has(reader,pendingTitle),"republished reader displays exact reviewed title");
  await evaluate(reader,`document.querySelector('[aria-labelledby="article-corrections"]').scrollIntoView({block:"center",behavior:"instant"})`);
  await sleep(900);
  await screenshot(reader,"republished-reader-mobile");
  // Operational failure rehearsal: commit one new withdrawal, deliberately
  // fail its cache purge and observe the separate response. Then recover
  // through the actual authenticated local Next operator revalidate route.
  const beforeFailure=await state();
  const warmAgain=await Promise.all([fetch(readerUrl),fetch(urlId)]);
  check(warmAgain.every(r=>r.ok),"republished routes warm before failed-purge rehearsal");
  await request("/__preview50","POST",{failNextRevalidation:true});
  const failed=await request(withdrawPath,"POST",{newsId:publicId,expectedRevisionVersion:7,expectedLiveRevisionVersion:7},publisherAuth);
  check(failed.status===200&&failed.body.publicCacheRefresh==="failed"&&failed.body.data.publicationStatus==="DRAFT","purge failure reported separately from committed withdrawal");
  check((await request("/api/v1/public/news/"+publicId)).status===404&&(await state()).forwardedRevalidations===beforeFailure.forwardedRevalidations,"origin hides story even though public server purge failed");
  const possiblyStale=await fetch(readerUrl);
  console.log("Cache response after synthetic failed withdrawal purge:",possiblyStale.status,possiblyStale.headers.get("x-nextjs-cache")??"not advertised");
  const recovered=await fetch(publicBase+"/api/revalidate",{method:"POST",headers:{"Content-Type":"application/json","x-revalidate-secret":"synthetic-preview-revalidation-secret-53-only"},body:JSON.stringify({tags:["news"]})});
  assert.equal(recovered.status,200,await recovered.text());
  await until(async()=>{const r=await Promise.all([fetch(readerUrl),fetch(urlId)]);return r.every(x=>x.status===404)},"actual operator purge recovers failed withdrawal");
  check(true,"authorized local operator purge recovers cached reader ID and slug to 404");
  const afterFailureHistory=(await request(storyPath(publicId)+"/history","GET",undefined,publisherAuth)).body.data;
  check(afterFailureHistory.filter(x=>x.kind==="WITHDRAWN"&&x.version===7).length===1,"purge recovery needs no repeat withdrawal or duplicate audit event");
  check(!exceptions.length,"no uncaught browser runtime errors");
  console.log("All private revision preview browser/API/public isolation checks passed.");
} finally {
  ws?.close();
  for(const child of [app,backend,chrome,publicApp].filter(Boolean)) if(child.pid) try{process.kill(-child.pid,"SIGTERM");}catch{}
  await sleep(500);
  await rm(profile,{recursive:true,force:true});
}
