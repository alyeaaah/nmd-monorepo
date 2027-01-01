// Local disposable DB/API, actual production CMS and public-site builds.
// Start the fixture and built apps on loopback before running this script.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
const api="http://127.0.0.1:8185", dashboard="http://127.0.0.1:4185", site="http://127.0.0.1:5173";
assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const db=new URL(process.env.DATABASE_URL);assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/settings62_[a-z0-9_]+$/);
const profile=await mkdtemp(join(tmpdir(),"catalog62-")),output=process.env.RUNNER_TEMP??"/tmp";
await mkdir(output,{recursive:true});
const chrome=spawn(process.env.CHROME_BIN??"/usr/bin/google-chrome-stable",["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9288",`--user-data-dir=${profile}`,"about:blank"],{stdio:"ignore",detached:true});
let ws,seq=0;const pending=new Map(),exceptions=[];
const check=(v,name)=>{assert.ok(v,name);console.log("PASS "+name)};
async function until(fn,name,ms=30000){const end=Date.now()+ms;while(Date.now()<end){try{if(await fn())return}catch{}await sleep(100)}throw Error("Timeout: "+name)}
function cdp(method,params={},sessionId){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timeout"))},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}))})}
async function evaluate(s,expression){const r=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},s);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
async function request(path,method="GET",body,token){const r=await fetch(api+path,{method,headers:{Origin:dashboard,...(body!==undefined?{"Content-Type":"application/json"}:{}),...(token?{Cookie:"dx_session="+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>null)}}
const info=async()=>(await request("/__settings62")).body;
const fault=async(body)=>request("/__settings62","POST",body);
async function session(token,width=1400){
  const {browserContextId}=await cdp("Target.createBrowserContext");
  const {targetId}=await cdp("Target.createTarget",{url:"about:blank",browserContextId});
  const {sessionId:s}=await cdp("Target.attachToTarget",{targetId,flatten:true});
  await cdp("Page.enable",{},s);await cdp("Runtime.enable",{},s);await cdp("Network.enable",{},s);
  await cdp("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:false},s);
  await cdp("Fetch.enable",{patterns:[{urlPattern:"https://*"}]},s);
  if(token){await cdp("Network.setCookie",{name:"dx_session",value:token,url:dashboard,path:"/",httpOnly:true,sameSite:"Lax"},s);await cdp("Network.setCookie",{name:"dx_signed_in",value:"1",url:dashboard,path:"/",sameSite:"Lax"},s);}
  return s;
}
const has=(s,t)=>evaluate(s,`document.body.innerText.includes(${JSON.stringify(t)})`);
const sw='button[role="switch"]';
async function nav(s,url){await cdp("Page.navigate",{url:"about:blank"},s);await until(()=>evaluate(s,'location.href==="about:blank"'),"unloaded");await cdp("Page.navigate",{url},s);await until(()=>evaluate(s,`location.href===${JSON.stringify(url)}`),"route "+url);}
async function ready(s,visible){await until(()=>evaluate(s,`(()=>{const b=document.querySelector('${sw}');return !!b&&!b.disabled&&b.getAttribute("aria-checked")==="${visible}"})()`),"persisted "+visible);check(await has(s,"Saved state: "+(visible?"Visible":"Hidden")),"saved state "+visible)}
async function click(s,selector){await evaluate(s,`(()=>{const b=document.querySelector(${JSON.stringify(selector)});if(!b||b.disabled)throw Error("unavailable "+${JSON.stringify(selector)});b.click()})()`)}
async function clickText(s,t){await evaluate(s,`(()=>{const b=[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===${JSON.stringify(t)}&&!b.disabled);if(!b)throw Error("missing "+${JSON.stringify(t)});b.click()})()`)}
async function activate(s){
  await cdp("Page.bringToFront",{},s);
  await evaluate(s,`document.querySelector('${sw}').focus()`);
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Enter",code:"Enter",windowsVirtualKeyCode:13,text:"\r",unmodifiedText:"\r"},s);
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Enter",code:"Enter",windowsVirtualKeyCode:13},s);
}
async function modal(s,title){try{await until(()=>has(s,title),title,6000)}catch(e){await shot(s,"modal-diagnostic");console.log(await evaluate(s,'document.body.innerText'));throw e;}check(await evaluate(s,'!!document.querySelector(\'[role="alertdialog"]\')'),"confirmation dialog")}
async function shot(s,name){await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));}
const settings=dashboard+"/dashboard/settings";
async function publicState(s,visible,productId){
  const before=await info();
  await nav(s,site+"/");await until(()=>has(s,"Synthetic Settings News"),"news remains available");
  check(await evaluate(s,`Boolean(document.querySelector('header a[href="/products"]'))===${visible}`),"public header follows visibility");
  check(await evaluate(s,`Boolean(document.querySelector('footer a[href="/products"]'))===${visible}`),"public footer follows visibility");
  check((await has(s,"Synthetic Settings Product"))===visible,"homepage products follow visibility");
  for(const url of ["/products","/products/"+productId]){
    const r=await fetch(site+url);const html=await r.text();
    check(r.status===(visible?200:404),"direct "+url+" status");
    check(html.includes("Synthetic Settings Product")===visible,"direct "+url+" content gate");
    if(!visible)check(/noindex/.test(html),"hidden route noindex");
  }
  await nav(s,site+"/news/synthetic-settings-news");
  await until(()=>has(s,"Synthetic Settings News"),"article remains available");
  check(await evaluate(s,`Boolean(document.querySelector('header a[href="/products"]'))===${visible} && Boolean(document.querySelector('footer a[href="/products"]'))===${visible}`),"news article navigation and footer follow visibility");
  const xml=await(await fetch(site+"/sitemap.xml")).text();
  check(xml.includes(site+"/products")===visible,"sitemap product URL follows visibility");
  check(xml.includes("synthetic-settings-news"),"sitemap retains news");
  if(!visible)check((await info()).productReads===before.productReads,"zero catalog requests when hidden");
}
try{
  await until(async()=>(await fetch(api+"/__settings62")).ok,"fixture");
  await until(async()=>(await fetch(dashboard+"/dashboard/")).ok,"CMS");
  await until(async()=>(await fetch(site)).ok,"public Next");
  await until(async()=>(await fetch("http://127.0.0.1:9288/json/version")).ok,"Chrome");
  const version=await(await fetch("http://127.0.0.1:9288/json/version")).json();console.log(version.Browser);
  ws=new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true})});
  ws.addEventListener("message",event=>{
    const msg=JSON.parse(event.data);
    if(msg.method==="Fetch.requestPaused")void cdp("Fetch.failRequest",{requestId:msg.params.requestId,errorReason:"BlockedByClient"},msg.sessionId).catch(()=>{});
    if(msg.method==="Runtime.exceptionThrown")exceptions.push(msg.params.exceptionDetails?.exception?.description??msg.params.exceptionDetails?.text);
    const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);if(msg.error)p.reject(Error(msg.error.message));else p.resolve(msg.result);
  });
  const {tokens,productId}=await info();
  const a=await session(tokens[0]),b=await session(tokens[1],390),other=await session(tokens[2]),reader=await session(null);
  await nav(a,settings);await ready(a,false);await nav(b,settings);await ready(b,false);
  check(await has(a,"Site settings"),"settings accessible with catalog off");
  await fault({failedAdminRead:true});await nav(a,settings);
  await until(()=>has(a,"Unable to read the saved setting"),"admin read failure");
  check(await evaluate(a,'[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Retry"&&!b.disabled)'),"shared retry action available after failed read");
  await fault({});await clickText(a,"Retry");await ready(a,false);
  check((await info()).writes===0,"retry restores persisted setting without mutation");

  await nav(other,settings);await until(()=>has(other,"Forbidden"),"non-admin direct route denied");
  check(!await evaluate(other,`!!document.querySelector('${sw}')`),"non-admin cannot access switch");
  await publicState(reader,false,productId);
  const initial=(await info()).writes;
  await activate(a);await modal(a,"Show products on NMDC Feed?");
  await clickText(a,"Cancel");await ready(a,false);check((await info()).writes===initial,"cancel makes zero writes");
  await activate(a);await modal(a,"Show products on NMDC Feed?");
  await clickText(a,"Show products");await ready(a,true);
  check((await info()).writes===initial+1,"one write per confirmed toggle");
  await nav(b,settings);await ready(b,true);await until(()=>evaluate(b,`document.querySelector('${sw}').getBoundingClientRect().width>=44`),"mobile switch width");check(await evaluate(b,`document.querySelector('${sw}').getBoundingClientRect().width>=44`),"mobile switch retains usable width");await shot(b,"settings-mobile-visible");
  await publicState(reader,true,productId);
  await fault({failedPublicRead:true});await publicState(reader,false,productId);
  await fault({invalidPublicRead:true});await publicState(reader,false,productId);
  await fault({failWrite:true});await nav(a,settings);await ready(a,true);
  await click(a,sw);await modal(a,"Hide products on NMDC Feed?");
  await clickText(a,"Hide products");await until(()=>has(a,"Could not confirm the save"),"save failure displayed");
  await ready(a,true);check((await request("/api/v1/public/catalog-settings")).body.data.showProducts===true,"failed write preserves persisted state");
  await fault({failPurge:true});
  await click(a,sw);await modal(a,"Hide products on NMDC Feed?");
  await clickText(a,"Hide products");await ready(a,false);
  await until(()=>has(a,"public cache refresh was not confirmed"),"purge failure warning distinct");
  await until(()=>evaluate(a,'!([...document.querySelectorAll(".ant-modal-mask")].some(m=>m.getBoundingClientRect().width>0 && getComputedStyle(m).opacity!=="0"))'),"confirmation overlay closed");
  await shot(a,"settings-cache-warning");
  await nav(b,settings);await ready(b,false);await publicState(reader,false,productId);
  await fault({});check((await request("/api/v1/admin/catalog-settings","PUT",{showProducts:false},tokens[0])).body.data.publicCacheRefresh==="revalidated","retry real cache purge");
  check((await info()).purges>=3,"real cache endpoint invoked");
  check(exceptions.length===0,"no browser runtime exception");
  console.log("Catalog settings browser smoke complete");
}finally{
  if(ws)ws.close();
  try{process.kill(-chrome.pid,"SIGTERM")}catch{}
  await sleep(300);await rm(profile,{recursive:true,force:true});
}
