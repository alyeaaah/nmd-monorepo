// Local built CMS + disposable real API/database + fake storage provider.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
const api="http://127.0.0.1:8185", dashboard="http://127.0.0.1:4185";
assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const db=new URL(process.env.DATABASE_URL);assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/catalog63_[a-z0-9_]+$/);
const profile=await mkdtemp(join(tmpdir(),"general63-")),output=process.env.RUNNER_TEMP??"/tmp";
await mkdir(output,{recursive:true});
const image64="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0WQAAAAASUVORK5CYII=";
const file=join(profile,"fixture.png");await writeFile(file,Buffer.from(image64,"base64"));
const chrome=spawn(process.env.CHROME_BIN??"/usr/bin/google-chrome-stable",["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9288",`--user-data-dir=${profile}/browser`,"about:blank"],{stdio:"ignore",detached:true});
let ws,seq=0;const pending=new Map(),exceptions=[],dialogs=new Set();
const check=(v,name)=>{assert.ok(v,name);console.log("PASS "+name)};
async function until(fn,name,ms=30000){const end=Date.now()+ms;while(Date.now()<end){try{if(await fn())return}catch{}await sleep(100)}throw Error("Timeout: "+name)}
function cdp(method,params={},sessionId){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timeout"))},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}))})}
async function evaluate(s,expression){const r=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},s);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
async function request(path,method="GET",body,token){const r=await fetch(api+path,{method,headers:{Origin:dashboard,...(body!==undefined?{"Content-Type":"application/json"}:{}),...(token?{Cookie:"dx_session="+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>null)}}
const info=async()=>(await request("/__catalog63")).body;
const fault=async(body)=>request("/__catalog63","POST",body);
async function session(token,width=1400){
  const {browserContextId}=await cdp("Target.createBrowserContext");
  const {targetId}=await cdp("Target.createTarget",{url:"about:blank",browserContextId});
  const {sessionId:s}=await cdp("Target.attachToTarget",{targetId,flatten:true});
  await cdp("Page.enable",{},s);await cdp("Runtime.enable",{},s);await cdp("Network.enable",{},s);await cdp("DOM.enable",{},s);
  await cdp("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:false},s);
  await cdp("Fetch.enable",{patterns:[{urlPattern:"https://*"}]},s);
  await cdp("Network.setCookie",{name:"dx_session",value:token,url:dashboard,path:"/",httpOnly:true,sameSite:"Lax"},s);
  await cdp("Network.setCookie",{name:"dx_signed_in",value:"1",url:dashboard,path:"/",sameSite:"Lax"},s);
  return s;
}
const has=(s,t)=>evaluate(s,`document.body.innerText.includes(${JSON.stringify(t)})`);
const button=(t)=>`[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===${JSON.stringify(t)})`;
const enabled=(s,t)=>evaluate(s,`(()=>{const b=${button(t)};return !!b&&!b.disabled})()`);
async function nav(s,path){await cdp("Page.bringToFront",{},s);await cdp("Page.navigate",{url:"about:blank"},s);await until(()=>evaluate(s,'location.href==="about:blank"'),"unloaded");const url=dashboard+"/dashboard"+path;await cdp("Page.navigate",{url},s);await until(()=>evaluate(s,`location.pathname===${JSON.stringify(new URL(url).pathname)}`),"route "+path);}
async function clickText(s,t){await cdp("Page.bringToFront",{},s);await evaluate(s,`(()=>{const b=${button(t)};if(!b||b.disabled)throw Error("missing or disabled "+${JSON.stringify(t)});b.click()})()`)}
async function fill(s,selector,value){await cdp("Page.bringToFront",{},s);await evaluate(s,`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el||el.disabled)throw Error("input missing");el.focus();const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event("input",{bubbles:true}));})()`)}
async function select(s,value){await evaluate(s,`(()=>{const el=document.querySelector("#product-category");el.value=${JSON.stringify(value)};el.dispatchEvent(new Event("change",{bubbles:true}));})()`)}
async function text(s,value){await cdp("Page.bringToFront",{},s);await evaluate(s,'document.querySelector(\'.ql-editor\').focus()');await cdp("Input.insertText",{text:value},s)}
async function upload(s){const {root}=await cdp("DOM.getDocument",{},s);const {nodeId}=await cdp("DOM.querySelector",{nodeId:root.nodeId,selector:"#product-upload"},s);assert.ok(nodeId);await cdp("DOM.setFileInputFiles",{nodeId,files:[file]},s);}
async function shot(s,name){await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));}
async function toggle(adminToken,on){const r=await request("/api/v1/admin/catalog-settings","PUT",{showProducts:on},adminToken);assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.data.showProducts,on)}
async function ready(s){await until(async()=>await enabled(s,"Save as draft")||await enabled(s,"Save changes")||await evaluate(s,'!!document.querySelector("#product-name")&&!document.querySelector("#product-name").disabled'),"product form ready")}
const nameValue=s=>evaluate(s,'document.querySelector("#product-name")?.value');
const descriptionValue=s=>evaluate(s,'document.querySelector(".ql-editor")?.innerText');
let editor, viewer, admin, newTab;
try{
  await until(async()=>(await fetch(api+"/__catalog63")).ok,"fixture");
  await until(async()=>(await fetch(dashboard+"/dashboard/")).ok,"CMS");
  await until(async()=>(await fetch("http://127.0.0.1:9288/json/version")).ok,"Chrome");
  const version=await(await fetch("http://127.0.0.1:9288/json/version")).json();console.log(version.Browser);
  ws=new WebSocket(version.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true})});
  ws.addEventListener("message",event=>{
    const msg=JSON.parse(event.data);
    if(msg.method==="Fetch.requestPaused") {
      const url=msg.params.request.url;
      const response=url.startsWith("https://fixture.invalid/") ? cdp("Fetch.fulfillRequest",{requestId:msg.params.requestId,responseCode:200,responseHeaders:[{name:"Content-Type",value:"image/png"}],body:image64},msg.sessionId) : cdp("Fetch.failRequest",{requestId:msg.params.requestId,errorReason:"BlockedByClient"},msg.sessionId);
      void response.catch(()=>{});
    }
    if(msg.method==="Page.javascriptDialogOpening"){const accept=dialogs.delete(msg.sessionId);void cdp("Page.handleJavaScriptDialog",{accept},msg.sessionId).catch(()=>{});}
    if(msg.method==="Runtime.exceptionThrown")exceptions.push(msg.params.exceptionDetails?.exception?.description??msg.params.exceptionDetails?.text);
    const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);if(msg.error)p.reject(Error(msg.error.message));else p.resolve(msg.result);
  });
  const {tokens,categoryId,legacyId}=await info();
  const [adminToken,editorToken,viewerToken]=tokens;
  admin=await session(adminToken);editor=await session(editorToken,390);viewer=await session(viewerToken);
  await nav(editor,"/products");await until(()=>has(editor,"Catalog unavailable"),"initial hidden direct list");
  check((await info()).catalogReads===0,"OFF direct list makes zero catalog reads");
  check(!await has(editor,"Product Management"),"OFF navigation hidden");
  await nav(admin,"/settings");await until(()=>has(admin,"Saved state: Hidden"),"admin can recover setting");
  await toggle(adminToken,true);
  await cdp("Page.bringToFront",{},editor);
  await until(()=>has(editor,"Synthetic historical item"),"visible list after ON");
  check((await has(editor,"Historical record")||await has(editor,"read-only")),"legacy is labeled read-only");
  check(!await evaluate(editor,'document.querySelector(\'[aria-label="Edit Synthetic historical item"]\')'),"legacy edit action not offered");
  await nav(editor,"/products/"+legacyId+"/edit");await until(()=>has(editor,"Historical product is read-only"),"direct legacy route safe");
  check(!await evaluate(editor,'!!document.querySelector("#product-name")'),"no general legacy mutation form");
  await nav(viewer,"/products");await until(()=>has(viewer,"Synthetic historical item"),"viewer can read list");
  check(!await has(viewer,"Add product"),"viewer no create action");
  await nav(viewer,"/products/create");await until(()=>has(viewer,"Forbidden"),"viewer direct create denied");
  await nav(editor,"/products/create");await ready(editor);await shot(editor,"mobile-create");
  await until(()=>evaluate(editor,'!document.querySelector("#product-category").disabled'),"category ready for keyboard");
  await evaluate(editor,'document.querySelector("#product-name").focus()');
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Tab",code:"Tab",windowsVirtualKeyCode:9},editor);
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Tab",code:"Tab",windowsVirtualKeyCode:9},editor);
  check(await evaluate(editor,'document.activeElement?.id==="product-category"'),"keyboard Tab reaches category from product name");
  check(await evaluate(editor,'document.documentElement.scrollWidth<=window.innerWidth+1'),"mobile form fits viewport");
  check(await has(editor,"Save the draft first"),"draft-first workflow shown");
  check(!await evaluate(editor,'[...document.querySelectorAll("input,select,label")].some(e=>/dosage|indication|composition|ATC/i.test((e.textContent??"")+" "+(e.getAttribute("aria-label")??"")))'),"no clinical form fields");
  await fill(editor,"#product-name","Synthetic general item");
  await clickText(editor,"Save as draft");
  await until(()=>evaluate(editor,'/\\/dashboard\\/products\\/\\d+\\/edit$/.test(location.pathname)'),"draft created and edit opened");
  await ready(editor);const id=await evaluate(editor,'location.pathname.split("/").at(-2)');
  let result=await request("/api/v1/admin/products/"+id,"GET",undefined,editorToken);
  assert.equal(result.status,200);check(result.body.data.publicationStatus==="DRAFT"&&result.body.data.catalogEligible===true&&result.body.data.images.length===0,"name-only general draft persisted");
  check(!await enabled(editor,"Publish product"),"publish disabled for incomplete draft");
  await nav(editor,"/products/"+id+"/edit");await ready(editor);
  check(await nameValue(editor)==="Synthetic general item","draft reopened after full reload");
  await until(()=>evaluate(editor,`[...document.querySelector('#product-category').options].some(o=>o.value===${JSON.stringify(categoryId)})`),"active category loaded");
  await select(editor,categoryId);await text(editor,"Synthetic general description");
  await fault({failProvider:true});await upload(editor);await until(()=>has(editor,"Image upload failed"),"upload error visible");
  check(await nameValue(editor)==="Synthetic general item" && (await descriptionValue(editor)).includes("Synthetic general description"),"upload failure preserves text");
  await fault({});await upload(editor);
  await until(()=>has(editor,"Images (1/5)"),"finalize receipt received");
  check(await enabled(editor,"Publish product"),"complete draft publish ready");
  await shot(editor,"mobile-ready");
  await clickText(editor,"Save as draft");
  await until(async()=>{const r=await request("/api/v1/admin/products/"+id,"GET",undefined,editorToken);return r.body?.data?.images?.length===1&&r.body?.data?.publicationStatus==="DRAFT"},"save finalized draft");
  await until(()=>has(editor,"Saved product"),"saved state");
  const saved=await request("/api/v1/admin/products/"+id,"GET",undefined,editorToken);
  const imageId=saved.body.data.images[0].id;
  check(saved.body.data.description.includes("Synthetic general description")&&saved.body.data.categoryId===categoryId,"description/category saved");
  await nav(editor,"/products/"+id+"/edit");await ready(editor);
  await until(()=>enabled(editor,"Publish product"),"reopened draft ready");
  await clickText(editor,"Publish product");
  await until(async()=>{const r=await request("/api/v1/admin/products/"+id,"GET",undefined,editorToken);return r.body?.data?.publicationStatus==="PUBLISHED"},"publish actual approved general product");
  await until(()=>has(editor,"Published"),"published tag");
  let pub=await request("/api/v1/public/products/"+id);
  check(pub.status===200&&pub.body.data.name==="Synthetic general item"&&pub.body.data.images.length===1,"public eligible product visible");
  check(!Object.hasOwn(pub.body.data,"indication")&&!Object.hasOwn(pub.body.data,"productImageReceipt"),"public data excludes clinical fields and receipt");
  let row=(await request("/api/v1/admin/products/"+id,"GET",undefined,editorToken)).body.data;
  check(row.images[0].id===imageId,"published retained image row identity");
  await nav(viewer,"/products/"+id+"/edit");await until(()=>has(viewer,"Forbidden"),"viewer direct edit denied");
  check((await request("/api/v1/admin/products/general/"+id,"PUT",{name:"Unauthorized",expectedUpdatedAt:row.updatedAt},viewerToken)).status===403,"viewer direct mutation denied");

  await cdp("Page.bringToFront",{},editor);await ready(editor);
  await fill(editor,"#product-name","My stale unsaved edit");
  const concurrent=await request("/api/v1/admin/products/general/"+id,"PUT",{name:"Concurrent saved edit",expectedUpdatedAt:row.updatedAt},editorToken);
  assert.equal(concurrent.status,200,JSON.stringify(concurrent.body));
  await clickText(editor,"Save changes");await until(()=>has(editor,"A newer saved version is available"),"stale conflict shown");
  check(await nameValue(editor)==="My stale unsaved edit","stale save retains typed value");
  check(await evaluate(editor,'Array.from(document.querySelectorAll(".ant-alert-message")).some(e=>e.textContent.includes("A newer saved version")&&e.getBoundingClientRect().width>130)'),"mobile conflict message has readable width");
  await shot(editor,"stale-recovery");
  dialogs.add(editor);await clickText(editor,"Reload saved version");
  await until(async()=>await nameValue(editor)==="Concurrent saved edit","explicit reload with confirmation");
  await ready(editor);
  await fill(editor,"#product-name","Unsaved through OFF");
  const beforeOff=(await request("/api/v1/admin/products/"+id,"GET",undefined,editorToken)).body.data;
  await toggle(adminToken,false);await cdp("Page.bringToFront",{},editor);
  await until(()=>has(editor,"Your unsaved work is retained in this tab"),"cross-session OFF reflected");
  check(await nameValue(editor)==="Unsaved through OFF","dirty value survives OFF");
  check(!await enabled(editor,"Save changes"),"OFF disables editing and saving");
  check(await evaluate(editor,'document.querySelector("#product-name").disabled && document.querySelector("#product-upload").disabled'),"OFF disables fields and upload");
  await shot(editor,"mobile-suspended");
  const readsAfter=(await info()).catalogReads,writesAfter=(await info()).catalogWrites;
  await sleep(5500);check((await info()).catalogReads===readsAfter,"no new catalog queries after OFF detection");
  check((await info()).catalogWrites===writesAfter,"no automatic save while OFF");
  newTab=await session(editorToken);
  for(const path of ["/products","/products/create","/products/"+id+"/edit","/product-categories"]){
    const reads=(await info()).catalogReads;await nav(newTab,path);await until(()=>has(newTab,"Catalog unavailable"),"new direct OFF route "+path);
    check(!await evaluate(newTab,'!!document.querySelector("#product-name")'),"new hidden route never instantiates form");
    check((await info()).catalogReads===reads,"new OFF route does not read catalog");
  }
  await toggle(adminToken,true);await cdp("Page.bringToFront",{},editor);
  await until(()=>enabled(editor,"Save changes"),"re-enable checks authoritative saved version");
  const after=(await request("/api/v1/admin/products/"+id,"GET",undefined,editorToken)).body.data;
  check(after.name===beforeOff.name&&after.updatedAt===beforeOff.updatedAt,"database preserved while disabled");
  check(await nameValue(editor)==="Unsaved through OFF","unsaved draft retained on re-enable");
  await clickText(editor,"Save changes");await until(()=>has(editor,"Saved product"),"save recovered edits after re-enable");
  const final=(await request("/api/v1/admin/products/"+id,"GET",undefined,editorToken)).body.data;
  check(final.name==="Unsaved through OFF"&&final.images[0].id===imageId,"saved update preserves existing image identity");
  const legacy=(await request("/api/v1/admin/products/"+legacyId,"GET",undefined,editorToken)).body.data;
  check(legacy.indication==="LEGACY_PRIVATE_63"&&legacy.composition==="LEGACY_COMPOSITION_63"&&!legacy.catalogEligible,"legacy data unchanged");

  await fault({visibilityFault:true});await cdp("Page.bringToFront",{},editor);
  await until(()=>has(editor,"Catalog unavailable"),"visibility read error suspends form");
  check(!await enabled(editor,"Save changes"),"read failure fails closed");
  await fault({});await until(()=>evaluate(editor,'!document.querySelector("#product-name").disabled'),"visibility recovery");
  await nav(editor,"/products?q=no-such-synthetic-record");await until(()=>has(editor,"No products match the current search"),"empty filter state");check(true,"empty filter state");
  await fault({listFault:true});await nav(editor,"/products");await until(()=>has(editor,"Synthetic list outage"),"list error state");check(true,"list error state");
  await shot(editor,"list-error");
  await fault({});await clickText(editor,"Retry");await until(()=>has(editor,"Synthetic historical item"),"list retry recovers");check(true,"list retry recovers");
  const stats=await info();check(stats.providerUploads===1&&stats.providerFinds===1&&stats.providerReads===1&&stats.providerDeletes===0,"fake provider finalized exactly one valid image; no deletes");
  check(exceptions.length===0,"no browser runtime exception");
  console.log("General product browser smoke complete");
}catch(error){
  if(editor){try{console.log("Editor diagnostic",await evaluate(editor,'({url:location.href,text:document.body.innerText.slice(0,3000)})'));await shot(editor,"diagnostic")}catch{}}
  throw error;
}finally{
  if(ws)ws.close();
  try{process.kill(-chrome.pid,"SIGTERM")}catch{}
  await sleep(300);await rm(profile,{recursive:true,force:true});
}
