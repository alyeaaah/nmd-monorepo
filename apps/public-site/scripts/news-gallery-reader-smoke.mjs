// Local-only, actual Next + backend + disposable PostgreSQL. No provider calls.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { openSync, closeSync } from "node:fs";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

assert.equal(process.env.NODE_ENV, "test");
assert.equal(process.env.RBAC_TEST_DATABASE, "1");
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, "127.0.0.1");
assert.match(db.pathname, /^\/preview50_gallery60_[a-z0-9_]+$/);
const api = "http://127.0.0.1:8185", base = "http://127.0.0.1:5173", dashboard = "http://127.0.0.1:4185";
const assets = "https://preview50.invalid/";
const output = process.env.RUNNER_TEMP || "/tmp";
await mkdir(output, {recursive:true});
const profile = await mkdtemp(join(tmpdir(), "gallery60-"));
const children = [];
function start(command,args,options={}) {
  const child=spawn(command,args,{stdio:"ignore",detached:true,...options});
  children.push(child);return child;
}
const check=(value,label)=>{assert.ok(value,label);console.log("PASS "+label);};
async function until(fn,label,ms=30000) {
  const end=Date.now()+ms;
  while(Date.now()<end){try{if(await fn())return;}catch{}await sleep(100);}
  throw Error("Timeout: "+label);
}
let ws,seq=0;
const pending=new Map(),errors=[],requests=[],held=new Map();
function cdp(method,params={},sessionId) {
  return new Promise((resolve,reject)=>{
    const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timeout"));},15000);
    pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
  });
}
async function ev(session,expression) {
  const result=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},session);
  if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
  return result.result.value;
}
async function request(path,method="GET",body,auth) {
  const response=await fetch(api+path,{method,headers:{Origin:dashboard,...(body?{"Content-Type":"application/json"}:{}),
    ...(auth?{Cookie:auth}:{})},body:body?JSON.stringify(body):undefined});
  return {status:response.status,body:await response.json(),cookies:response.headers.getSetCookie()};
}
const fixture=async()=> (await request("/__preview50")).body;
async function login(credentials){
  const r=await request("/api/v1/auth/login","POST",credentials);
  assert.equal(r.status,200,JSON.stringify(r.body));
  return r.cookies.map(cookie=>cookie.split(";")[0]).join("; ");
}
const gallerySel='section[aria-labelledby]:has(button[aria-label="Next photo"]), section[aria-labelledby]:has(h2):has(figure):has([role="status"])';
const gallery="document.querySelector("+JSON.stringify(gallerySel)+")";
const current=async s=>await ev(s,`(()=>{const g=${gallery};return g&&{text:g.innerText,src:g.querySelector("img")?.getAttribute("src"),alt:g.querySelector("img")?.alt,loaded:g.querySelector("img")?.naturalWidth>0&&g.querySelector("img")?.hasAttribute("width"),width:g.querySelector("img")?.getAttribute("width"),height:g.querySelector("img")?.getAttribute("height"),position:g.querySelector('[role="status"]')?.textContent,previous:g.querySelector('[aria-label="Previous photo"]')?.getAttribute("aria-disabled"),next:g.querySelector('[aria-label="Next photo"]')?.getAttribute("aria-disabled"),focus:document.activeElement?.getAttribute("aria-label"),rect:g.getBoundingClientRect().width}})()`);
const photo=(file,alt,caption="Caption "+alt,credit="Synthetic photographer")=>({url:assets+file,altText:alt,caption,credit});
const first=photo("gallery-60-first.svg","First scene");
const second=photo("gallery-60-second.svg","Second scene","LongCaption".repeat(28),"LongCredit".repeat(22));
const broken=photo("gallery-60-missing.svg","Broken scene");
const hidden=photo("gallery-60-unpublished.svg","UNPUBLISHED_ONLY_60");
async function navigate(s,path) {
  await cdp("Page.navigate",{url:"about:blank"},s);
  await until(()=>ev(s,'location.href==="about:blank"'),"previous doc unloaded");
  await cdp("Page.navigate",{url:base+path},s);
  await until(()=>ev(s,"location.pathname==="+JSON.stringify(path)+"&&!!document.querySelector('article h1')"),"reader loaded");
}
async function show(s){await ev(s,`${gallery}.scrollIntoView({block:"center"})`);}
async function shot(s,name) {await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));}
async function shotGallery(s,name) {
  const clip=await ev(s,`(()=>{const r=(${gallery}).getBoundingClientRect();return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height,scale:1}})()`);
  await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png",clip,captureBeyondViewport:true},s)).data,"base64"));
}
async function key(s,k,code){
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:k,code:k,windowsVirtualKeyCode:code,...(k==="Enter"?{text:"\r",unmodifiedText:"\r"}:{})},s);
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:k,code:k,windowsVirtualKeyCode:code},s);
}
async function focus(s,name){await ev(s,`document.querySelector('[aria-label='+JSON.stringify(${JSON.stringify(name)})+']').focus()`);}
const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#d7e4ef"/><circle cx="320" cy="155" r="78" fill="#325e83"/><text x="320" y="275" text-anchor="middle" font-family="sans-serif" font-size="28" fill="#173851">Synthetic gallery image</text></svg>').toString("base64");
function release(session,requestId){return cdp("Fetch.fulfillRequest",{requestId,responseCode:200,responseHeaders:[{name:"Content-Type",value:"image/svg+xml"}],body:svg},session);}
async function session(width,height){
  const {browserContextId}=await cdp("Target.createBrowserContext");
  const {targetId}=await cdp("Target.createTarget",{url:"about:blank",browserContextId});
  const {sessionId:s}=await cdp("Target.attachToTarget",{targetId,flatten:true});
  for(const method of ["Page.enable","Runtime.enable","Network.enable"]) await cdp(method,{},s);
  await cdp("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false},s);
  await cdp("Network.setBlockedURLs",{urls:["http://localhost:*"]},s);
  await cdp("Fetch.enable",{patterns:[{urlPattern:"https://*"}]},s);
  return s;
}

try {
  start("pnpm",["--filter","backend-api","exec","node","--import","tsx","tests/news-private-preview-fixture.ts"],{stdio:["ignore","inherit","inherit"]});
  await until(async()=>(await fetch(api+"/__preview50")).ok,"fixture ready");
  const {credentials,categoryId}=await fixture();
  const writer=await login(credentials[0]),editor=await login(credentials[1]);
  const admin=id=>"/api/v1/admin/news/"+id;
  const review=async(id,v,action,auth)=>request(admin(id)+"/"+action,"POST",{newsId:id,version:v},auth);
  async function publish(name,gallery,content){
    const body={title:name,author:"Synthetic reporter",categoryId,thumbnailUrl:assets+"cover.svg",thumbnailAltText:"Synthetic cover",metaDescription:"Synthetic reader summary",content,gallery};
    const r=await request("/api/v1/admin/news","POST",body,writer);
    assert.equal(r.status,201,JSON.stringify(r.body));
    const {id,slug}=r.body.data;
    assert.equal((await review(id,1,"submit",writer)).status,200);
    const approved=await review(id,1,"approve",editor);
    assert.equal(approved.status,200,JSON.stringify(approved.body));
    return {id,slug,path:"/news/"+slug};
  }
  const one=await publish("One gallery photo",[first],null);
  const multi=await publish("Multiple gallery photos",[first,second,broken],"<p>Reader body stays readable.</p>");
  const none=await publish("Article without gallery",[],"<p>Article-only story body.</p>");
  const env={...process.env,NODE_ENV:"production",NEXT_PUBLIC_API_URL:api,API_UPSTREAM_URL:api,NEXT_PUBLIC_PUBLIC_URL:base,NEXT_PUBLIC_DASHBOARD_URL:dashboard,DASHBOARD_UPSTREAM_URL:dashboard,
    NEXT_PUBLIC_GOOGLE_CLIENT_ID:"test-client-id.apps.googleusercontent.test",NEXT_PUBLIC_CAPTCHA_ENABLED:"false",NEXT_PUBLIC_CAPTCHA_SITE_KEY:"test-captcha-site-key",REVALIDATE_SECRET:"synthetic-preview-revalidation-secret-53-only"};
  await rm("apps/public-site/.next",{recursive:true,force:true});
  const log=openSync(join(output,"public-build.log"),"w");
  const build=spawn("pnpm",["--filter","public-site","build"],{env,stdio:["ignore",log,log]});
  assert.equal(await new Promise((resolve,reject)=>{build.on("error",reject);build.on("exit",resolve);}),0,"Next production build");
  closeSync(log);
  check(true,"production Next build against actual synthetic API");
  start("pnpm",["--filter","public-site","start"],{env});
  await until(async()=>(await fetch(base)).ok,"production reader",60000);
  start(process.env.CHROME_BIN || "/usr/bin/google-chrome-stable",["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9288",`--user-data-dir=${profile}`,"about:blank"]);
  await until(async()=>(await fetch("http://127.0.0.1:9288/json/version")).ok,"Chrome");
  const version=await(await fetch("http://127.0.0.1:9288/json/version")).json();
  console.log("Browser "+version.Browser);
  ws=new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
  ws.addEventListener("message",event=>{
    const m=JSON.parse(event.data),p=pending.get(m.id);
    if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}
    if(m.method==="Runtime.exceptionThrown")errors.push(m.params.exceptionDetails?.exception?.description??m.params.exceptionDetails?.text);
    if(m.method!=="Fetch.requestPaused")return;
    const {requestId,request}=m.params,s=m.sessionId;requests.push({s,url:request.url,headers:request.headers});
    if(request.url===assets+"gallery-60-second.svg")held.set(s,requestId);
    else if(request.url.startsWith(assets)&&!request.url.includes("missing")&&!request.url.includes("gallery-60-invalid"))void release(s,requestId).catch(e=>errors.push(e.message));
    else void cdp("Fetch.failRequest",{requestId,errorReason:"BlockedByClient"},s).catch(e=>errors.push(e.message));
  });
  const desktop=await session(1280,960),mobile=await session(320,760);
  await navigate(desktop,none.path);
  check(!await ev(desktop,`!!(${gallery})`)&&await ev(desktop,'document.querySelector("article").innerText.includes("Article-only story body.")'),"article-only layout unchanged and no gallery");
  await shot(desktop,"empty-gallery-article");
  await navigate(desktop,one.path);await show(desktop);
  try { await until(async()=> (await current(desktop))?.loaded,"one photo loaded"); }
  catch (error) { console.log("One-photo diagnosis",await current(desktop),requests.map(r=>r.url),errors);await shot(desktop,"diagnosis");throw error; }
  let c=await current(desktop);
  check(c.alt==="First scene"&&c.width==="640"&&c.height==="360"&&c.position==="Photo 1 of 1"&&c.previous===undefined&&c.next===undefined&&c.text.includes("Caption First scene")&&c.text.includes("Credit: Synthetic photographer"),"gallery-only story displays one photo, alt, caption, credit, no redundant controls");
  await shotGallery(desktop,"single-photo");
  await navigate(desktop,multi.path);await show(desktop);
  await until(async()=> (await current(desktop))?.loaded,"first photo loaded");
  c=await current(desktop);
  check(c.alt==="First scene"&&c.position==="Photo 1 of 3"&&c.previous==="true"&&c.next==="false","first position and boundaries follow response order");
  check(!requests.some(r=>r.s===desktop&&[assets+"gallery-60-second.svg",assets+"gallery-60-missing.svg",assets+"gallery-60-unpublished.svg"].includes(r.url)),"offscreen photos not fetched before navigation");
  const frame=await ev(desktop,`${gallery}.querySelector("figure>div").getBoundingClientRect().height`);
  await focus(desktop,"Previous photo");await key(desktop,"Enter",13);
  check((await current(desktop)).position==="Photo 1 of 3","aria-disabled previous remains focusable and cannot cross boundary");
  await focus(desktop,"Next photo");await key(desktop,"Enter",13);
  await until(()=>held.has(desktop),"deliberately delayed second image");
  c=await current(desktop);
  check(c.alt==="Second scene"&&c.position==="Photo 2 of 3"&&c.focus==="Next photo"&&c.text.includes("Loading photo")&&c.text.includes(second.caption),"keyboard navigation preserves focus, position and metadata while loading");
  check(Math.abs((await ev(desktop,`${gallery}.querySelector("figure>div").getBoundingClientRect().height`))-frame)<1,"stable reserved frame while second image loads");
  await shotGallery(desktop,"loading-photo");
  await release(desktop,held.get(desktop));held.delete(desktop);
  await until(async()=> (await current(desktop))?.loaded,"second image loaded");
  check((await current(desktop)).alt==="Second scene","second asset loads progressively");
  await key(desktop,"ArrowRight",39);
  await until(async()=> (await current(desktop))?.text.includes("Foto tidak tersedia"),"broken asset fallback");
  c=await current(desktop);
  check(c.position==="Photo 3 of 3"&&c.next==="true"&&c.previous==="false"&&c.text.includes("Broken scene")&&c.text.includes("Caption Broken scene")&&c.text.includes("Credit: Synthetic photographer"),"last broken asset fallback retains metadata and controls");
  check(await ev(desktop,'document.querySelector("article").innerText.includes("Reader body stays readable.")'),"broken asset does not block story");
  await shotGallery(desktop,"broken-photo");
  await key(desktop,"ArrowRight",39);check((await current(desktop)).position==="Photo 3 of 3","arrow does not wrap at last");
  await key(desktop,"ArrowLeft",37);
  await until(()=>held.has(desktop)||current(desktop).then(v=>v.loaded),"keyboard previous");
  if(held.has(desktop)){await release(desktop,held.get(desktop));held.delete(desktop);}
  await until(async()=> (await current(desktop))?.loaded,"previous loaded");
  check((await current(desktop)).position==="Photo 2 of 3","arrow previous works from focused boundary");
  await key(desktop,"Tab",9);check(!await ev(desktop,`${gallery}.contains(document.activeElement)`),"Tab leaves gallery");
  await key(desktop,"ArrowRight",39);check((await current(desktop)).position==="Photo 2 of 3","arrow outside gallery does not navigate");
  await navigate(mobile,multi.path);await show(mobile);
  await until(async()=> (await current(mobile))?.loaded,"mobile first loaded");
  await focus(mobile,"Next photo");await key(mobile,"Enter",13);
  await until(()=>held.has(mobile),"mobile second request");await release(mobile,held.get(mobile));held.delete(mobile);
  await until(async()=> (await current(mobile))?.loaded,"mobile second loaded");
  check(await ev(mobile,`(()=>{const g=${gallery};const box=g.getBoundingClientRect();return box.right<=320&&box.left>=0&&g.scrollWidth<=g.clientWidth+1&&document.documentElement.scrollWidth<=320&&[...g.querySelectorAll("button")].every(b=>b.getBoundingClientRect().height>=44)})()`),"320px layout wraps long caption and credit, touch targets >=44px");
  await shotGallery(mobile,"mobile-long-caption");
  for(const width of [360,390]){
    await cdp("Emulation.setDeviceMetricsOverride",{width,height:760,deviceScaleFactor:1,mobile:false},mobile);
    check(await ev(mobile,`(()=>{const g=${gallery};const box=g.getBoundingClientRect();return box.right<=${width}&&box.left>=0&&g.scrollWidth<=g.clientWidth+1&&document.documentElement.scrollWidth<=${width}})()`),width+"px gallery reflow");
  }
  await navigate(desktop,"/news/legacy-gallery-invalid-url");await show(desktop);
  check((await current(desktop)).text.includes("Foto tidak tersedia")&&(await current(desktop)).text.includes("Legacy gallery caption")&&!requests.some(r=>r.url.includes("gallery-60-invalid")),"unsafe legacy asset fallback, no request to credentials URL");
  await shotGallery(desktop,"unsafe-legacy-fallback");

  // Exercise real draft/approval separation and real Next cache tag refresh.
  const publicBefore=await fetch(base+multi.path);
  const cachedBefore=await publicBefore.text();
  const livePath="/api/v1/public/news/"+multi.id;
  const old=(await request(livePath)).body.data;
  check(old.gallery.map(entry=>entry.altText).join(",")==="First scene,Second scene,Broken scene"&&old.gallery.every(entry=>!Object.hasOwn(entry,"assetId")),"public API approved order with no private asset IDs");
  const reordered=[broken,hidden,first];
  assert.equal((await request(admin(multi.id),"PATCH",{expectedRevisionVersion:1,gallery:reordered},writer)).status,200);
  assert.equal((await review(multi.id,2,"submit",writer)).status,200);
  assert.deepEqual((await request(livePath)).body.data,old);
  check(cachedBefore.includes("First scene")&&!cachedBefore.includes(hidden.altText)&&!(await(await fetch(base+multi.path)).text()).includes(hidden.altText),"working and submitted new photo absent from public API and cached HTML");
  await navigate(desktop,multi.path);
  check((await current(desktop)).alt==="First scene"&&!await ev(desktop,"document.body.innerText.includes("+JSON.stringify(hidden.altText)+")"),"pending new photo absent from browser");
  const initial=(await fixture()).forwardedRevalidations;
  assert.equal((await request("/__preview50","POST",{enableRealRevalidation:true})).status,200);
  assert.equal((await review(multi.id,2,"approve",editor)).status,200);
  await until(async()=> (await fixture()).forwardedRevalidations>initial,"actual Next news tag purge");
  await until(async()=> {const r=await fetch(base+multi.path);return r.ok&&(await r.text()).includes(hidden.altText);},"published reordered cache");
  check((await request(livePath)).body.data.gallery.map(p=>p.altText).join(",")==="Broken scene,UNPUBLISHED_ONLY_60,First scene","only exact approved reorder changes public API");
  await navigate(desktop,multi.path);await show(desktop);
  await until(async()=> (await current(desktop))?.text.includes("Foto tidak tersedia"),"reordered first fallback");
  check((await current(desktop)).position==="Photo 1 of 3"&&(await current(desktop)).text.includes("Broken scene"),"reader displays newly approved order from first position");
  await focus(desktop,"Next photo");await key(desktop,"Enter",13);
  await until(async()=> (await current(desktop))?.loaded,"newly approved photo loads");
  check((await current(desktop)).alt===hidden.altText,"new photo visible only after approval");
  await shotGallery(desktop,"approved-reorder");
  await navigate(desktop,"/news/"+multi.id);
  check((await current(desktop)).position==="Photo 1 of 3","numeric ID reader remains functional");
  check(!requests.filter(r=>r.url.startsWith(assets)).some(r=>Object.keys(r.headers).some(k=>k.toLowerCase()==="referer")&&r.url.includes("gallery-60")),"gallery image requests do not send referrer");
  check(!errors.length,"no browser runtime errors: "+JSON.stringify(errors));
  console.log("All reader gallery checks passed.");
} finally {
  ws?.close();
  for(const child of children.reverse())if(child.pid)try{process.kill(-child.pid,"SIGTERM");}catch{}
  await sleep(500);
  await rm(profile,{recursive:true,force:true});
}
