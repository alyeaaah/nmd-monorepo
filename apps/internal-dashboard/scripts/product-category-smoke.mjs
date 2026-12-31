// Local built CMS + disposable real API/database + fake storage provider.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
const api="http://127.0.0.1:8185", dashboard="http://127.0.0.1:4185";
assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const db=new URL(process.env.DATABASE_URL);assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/catalog65_[a-z0-9_]+$/);
const profile=await mkdtemp(join(tmpdir(),"category65-")),output=process.env.RUNNER_TEMP??"/tmp";
await mkdir(output,{recursive:true});
const image64="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0WQAAAAASUVORK5CYII=";
const chrome=spawn(process.env.CHROME_BIN??"/usr/bin/google-chrome-stable",["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9288",`--user-data-dir=${profile}/browser`,"about:blank"],{stdio:"ignore",detached:true});
let ws,seq=0;const pending=new Map(),exceptions=[],dialogs=new Set();
const check=(v,name)=>{assert.ok(v,name);console.log("PASS "+name)};
async function until(fn,name,ms=30000){const end=Date.now()+ms;while(Date.now()<end){try{if(await fn())return}catch{}await sleep(100)}throw Error("Timeout: "+name)}
function cdp(method,params={},sessionId){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timeout"))},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}))})}
async function evaluate(s,expression){const r=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},s);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
async function request(path,method="GET",body,token){const r=await fetch(api+path,{method,headers:{Origin:dashboard,...(body!==undefined?{"Content-Type":"application/json"}:{}),...(token?{Cookie:"dx_session="+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>null)}}
const info=async()=>(await request("/__catalog65")).body;
const fault=async(body)=>request("/__catalog65","POST",body);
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
async function fill(s,selector,value){await cdp("Page.bringToFront",{},s);await evaluate(s,`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el||el.disabled)throw Error("input missing");el.focus();const set=Object.getOwnPropertyDescriptor(el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,"value").set;set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event("input",{bubbles:true}));})()`)}
async function shot(s,name){await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));}
async function toggle(adminToken,on){const r=await request("/api/v1/admin/catalog-settings","PUT",{showProducts:on},adminToken);assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.data.showProducts,on)}

const path="/product-categories";
const ready=async s=>until(()=>enabled(s,"Save"),"category form ready");
const nameValue=s=>evaluate(s,'document.querySelector("#category-name")?.value');
const descriptionValue=s=>evaluate(s,'document.querySelector("#category-description")?.value');
let editor,viewer,admin;
try{
  await until(async()=>(await fetch(api+"/__catalog65")).ok,"fixture");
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

  const {tokens,categoryId,destinationId,productId}=await info();
  const [adminToken,editorToken,viewerToken]=tokens;
  const categoryApi="/api/v1/admin/product-categories",newsApi="/api/v1/public/news-categories?q=Synthetic%20shared";
  const getCategory=async id=>(await request(categoryApi+"/"+id,"GET",undefined,editorToken)).body.data;
  const publicOptions=async()=> (await request("/api/v1/public/product-categories?q=Synthetic")).body.data;
  const newsBefore=await request(newsApi);assert.equal(newsBefore.status,200);
  editor=await session(editorToken,390);viewer=await session(viewerToken);admin=await session(adminToken);
  for(const route of [path,path+"/create",path+"/"+categoryId+"/edit"]){
    await nav(editor,route);await until(()=>has(editor,"Catalog unavailable"),"hidden direct "+route);
    check(!await evaluate(editor,'!!document.querySelector("#category-name")'),"OFF direct route no form "+route);
  }
  check((await info()).catalogReads===0,"OFF direct routes make zero catalog reads");
  check(!await has(editor,"Product Management"),"OFF navigation hidden");
  await toggle(adminToken,true);
  await nav(editor,path);await until(()=>has(editor,"Synthetic shared category"),"category list visible");
  check(await has(editor,"Synthetic destination"),"active empty category admin list");
  let options=await publicOptions();check(options.length===1&&options[0].id===categoryId,"public filter only category with eligible visible product");
  await nav(viewer,path);await until(()=>has(viewer,"Synthetic shared category"),"viewer list");
  check(!await has(viewer,"Add Category"),"viewer no create control");
  await nav(viewer,path+"/create");await until(()=>has(viewer,"Forbidden"),"viewer create denied");
  await nav(editor,path+"/create");await ready(editor);await shot(editor,"mobile-create");
  check(await evaluate(editor,'document.documentElement.scrollWidth<=innerWidth+1'),"mobile create fits viewport");
  check(await evaluate(editor,'(()=>{const h=document.querySelector(".ant-card-head-title");return h.scrollWidth<=h.clientWidth+1})()'),"mobile category heading fits");
  await evaluate(editor,'document.querySelector("#category-name").focus()');
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Tab",code:"Tab",windowsVirtualKeyCode:9},editor);
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Tab",code:"Tab",windowsVirtualKeyCode:9},editor);
  check(await evaluate(editor,'document.activeElement?.getAttribute("aria-label")==="Category active"'),"keyboard Tab reaches category status");
  await clickText(editor,"Save");await until(()=>has(editor,"Category Name is required"),"required field");check(true,"empty category name validation");
  await fill(editor,"#category-name","Synthetic new category");
  await fill(editor,"#category-description","General category");
  await toggle(adminToken,false);await cdp("Page.bringToFront",{},editor);
  await until(()=>has(editor,"Catalog unavailable"),"dirty new category paused");
  check(await nameValue(editor)==="Synthetic new category"&&!await enabled(editor,"Save"),"OFF keeps new category draft and disables save");
  await toggle(adminToken,true);await cdp("Page.bringToFront",{},editor);await ready(editor);
  check(await descriptionValue(editor)==="General category","ON restores unsaved new category description");
  await clickText(editor,"Save");await until(async()=>await has(editor,"Synthetic new category")&&!await evaluate(editor,'!!document.querySelector("#category-name")'),"category create return");
  check((await request(categoryApi+"?q=Synthetic%20new","GET",undefined,editorToken)).body.meta.total===1,"CMS category saved");
  // Change actual product assignment and verify product options plus taxonomy independence.
  const current=(await request("/api/v1/admin/products/"+productId,"GET",undefined,editorToken)).body.data;
  const moved=await request("/api/v1/admin/products/general/"+productId,"PUT",{categoryId:destinationId,expectedUpdatedAt:current.updatedAt},editorToken);assert.equal(moved.status,200,JSON.stringify(moved.body));
  check((await publicOptions()).length===1&&(await publicOptions())[0].id===destinationId,"public category filter reflects assignment change");
  await nav(editor,path+"/"+destinationId+"/edit");await ready(editor);
  await fill(editor,"#category-name","Unsaved category rename");
  await fill(editor,"#category-description","Unsaved note");
  check(await has(editor,"Unsaved changes"),"dirty state shown");
  const first=await getCategory(destinationId);
  const updated=await request(categoryApi+"/"+destinationId,"PUT",{expectedUpdatedAt:first.updatedAt,name:"Synthetic remote rename"},adminToken);assert.equal(updated.status,200);
  if(await enabled(editor,"Save")) await clickText(editor,"Save");
  await until(()=>has(editor,"A newer saved category is available"),"stale conflict");
  check(await nameValue(editor)==="Unsaved category rename"&&(await descriptionValue(editor))==="Unsaved note","stale write retains local values");
  check(!await enabled(editor,"Save"),"stale form cannot overwrite");
  await clickText(editor,"Copy unsaved values");
  check(await evaluate(editor,`document.querySelector('[aria-label="Unsaved category values"]').value.includes("Unsaved note")`),"copy recovery retains category values");
  await shot(editor,"stale-recovery");
  dialogs.add(editor);await clickText(editor,"Reload saved version");await until(()=>nameValue(editor).then(v=>v==="Synthetic remote rename"),"explicit reload");await ready(editor);
  check(await nameValue(editor)==="Synthetic remote rename","explicit reload uses latest version");
  await fill(editor,"#category-name","Synthetic suspended change");
  await toggle(adminToken,false);await cdp("Page.bringToFront",{},editor);
  await until(()=>has(editor,"Catalog unavailable"),"dirty form detects OFF");
  check(await nameValue(editor)==="Synthetic suspended change","OFF retains dirty category");
  check(!await enabled(editor,"Save"),"OFF disables category save");
  await shot(editor,"mobile-suspended");
  const counts=await info();await sleep(6000);
  check((await info()).catalogReads===counts.catalogReads&&(await info()).catalogWrites===counts.catalogWrites,"OFF no category reads or writes during polling");
  await nav(viewer,path+"/"+destinationId+"/edit");await until(()=>has(viewer,"Forbidden"),"viewer no editor while OFF");
  check((await request(newsApi)).body.data[0].name===newsBefore.body.data[0].name,"news filter unaffected while catalog OFF");
  await toggle(adminToken,true);await cdp("Page.bringToFront",{},editor);await ready(editor);
  check(await nameValue(editor)==="Synthetic suspended change","ON restores editor without discarding input");
  await clickText(editor,"Save");await until(async()=>await has(editor,"Synthetic suspended change")&&!await evaluate(editor,'!!document.querySelector("#category-name")'),"saved after ON");
  const saved=await getCategory(destinationId);check(saved.name==="Synthetic suspended change","saved category rename persisted");
  check((await publicOptions())[0].name===saved.name,"public filter rename refreshed");
  await nav(editor,"/products");await until(()=>has(editor,saved.name),"product label refresh");check(true,"product list reflects category rename");
  await nav(editor,"/products/"+productId+"/edit");
  await until(()=>evaluate(editor,'!!document.querySelector("#product-category")&&document.querySelector("#product-category").selectedOptions[0]?.textContent==="Synthetic suspended change"'),"product form category option refresh");
  check(true,"product form options reflect category rename");
  await nav(editor,path+"/"+destinationId+"/edit");await ready(editor);
  await evaluate(editor,`document.querySelector('[aria-label="Category active"]').click()`);
  check(await has(editor,"Assigned products keep their category"),"deactivate consequence shown");
  dialogs.add(editor);await clickText(editor,"Save");await until(async()=>!(await getCategory(destinationId)).status,"deactivate persisted");
  check((await publicOptions()).length===0,"inactive assigned category hidden publicly");
  check((await request("/api/v1/admin/products/"+productId,"GET",undefined,editorToken)).body.data.categoryId===destinationId,"deactivation preserves assignment");
  await nav(editor,path+"/"+destinationId+"/edit");await ready(editor);
  await evaluate(editor,`document.querySelector('[aria-label="Category active"]').click()`);await clickText(editor,"Save");
  await until(async()=>(await getCategory(destinationId)).status,"reactivate");
  check((await publicOptions())[0].id===destinationId,"reactivate restores public category");
  check(JSON.stringify((await request(newsApi)).body)===JSON.stringify(newsBefore.body),"news filters unchanged across entire workflow");
  await fault({listFault:true});await nav(editor,path);await until(()=>has(editor,"Synthetic category list outage"),"error state");await shot(editor,"list-error");
  await fault({});await clickText(editor,"Retry");await until(()=>has(editor,"Synthetic suspended change"),"retry recovers");check(true,"category list error retry");
  check(exceptions.length===0,"no browser runtime exception");
  console.log("Product category browser smoke complete");
}catch(error){
  if(editor){try{console.log("Editor diagnostic",await evaluate(editor,'({url:location.href,text:document.body.innerText.slice(0,3000)})'));await shot(editor,"diagnostic")}catch{}}
  throw error;
}finally{
  if(ws)ws.close();
  try{process.kill(-chrome.pid,"SIGTERM")}catch{}
  await sleep(300);await rm(profile,{recursive:true,force:true});
}
