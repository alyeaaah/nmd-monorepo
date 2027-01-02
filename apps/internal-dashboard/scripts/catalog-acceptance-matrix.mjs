// Local disposable DB/API, actual production CMS and public-site builds.
// Start the fixture and built apps on loopback before running this script.
import assert from "node:assert/strict";
import { verifyLaunchRoles } from "./launch-role-matrix.mjs";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
const api="http://127.0.0.1:8185", dashboard="http://127.0.0.1:4185", site="http://127.0.0.1:5173";
assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const db=new URL(process.env.DATABASE_URL);assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/catalog67_[a-z0-9_]+$/);
const profile=await mkdtemp(join(tmpdir(),"catalog67-")),output=process.env.RUNNER_TEMP??"/tmp";
await mkdir(output,{recursive:true});
const chrome=spawn(process.env.CHROME_BIN??"/usr/bin/google-chrome-stable",["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9288",`--user-data-dir=${profile}`,"about:blank"],{stdio:"ignore",detached:true});
let ws,seq=0;const pending=new Map(),exceptions=[];
const check=(v,name)=>{assert.ok(v,name);console.log("PASS "+name)};
async function until(fn,name,ms=30000){const end=Date.now()+ms;while(Date.now()<end){try{if(await fn())return}catch{}await sleep(100)}throw Error("Timeout: "+name)}
function cdp(method,params={},sessionId){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timeout"))},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}))})}
async function evaluate(s,expression){const r=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},s);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
async function request(path,method="GET",body,token){const r=await fetch(api+path,{method,headers:{Origin:dashboard,...(body!==undefined?{"Content-Type":"application/json"}:{}),...(token?{Cookie:"dx_session="+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>null),headers:r.headers}}
const info=async()=>(await request("/__catalog67")).body;
const fault=async(body)=>request("/__catalog67","POST",body);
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
async function nav(s,url){await cdp("Page.bringToFront",{},s);await cdp("Page.navigate",{url:"about:blank"},s);await until(()=>evaluate(s,'location.href==="about:blank"'),"unloaded");await cdp("Page.navigate",{url},s);await until(()=>evaluate(s,`location.href===${JSON.stringify(url)}`),"route "+url);}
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
async function shot(s,name){await sleep(700);await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));}

const settings=dashboard+"/dashboard/settings",catalog="/api/v1/admin/products",categories="/api/v1/admin/product-categories",feed="/api/v1/open/products",settingsApi="/api/v1/admin/catalog-settings",media="/api/v1/admin/media/direct-uploads",news="/api/v1/admin/news",publicNews="/api/v1/public/news";
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0WQAAAAASUVORK5CYII=","base64");
const publicPaths=(ids)=>["/api/v1/public/products","/api/v1/public/products/latest","/api/v1/public/products/"+ids.eligible,"/api/v1/public/product-categories"];
const getSnapshot=async(id)=>(await request("/__catalog67/snapshot?newsId="+id)).body;
function requireStatus(r,expected,context){assert.equal(r.status,expected,context+": "+String(r.body?.error??r.body?.message??""))}
async function assertOff(path,method="GET",body,token){const r=await request(path,method,body,token);requireStatus(r,404,path);assert.equal(r.body.code,"CATALOG_UNAVAILABLE");assert.equal(r.headers.get("cache-control"),"no-store");}
const providers=s=>[s.providerSigns,s.providerUploads,s.providerFinds,s.providerReads,s.providerDeletes];
async function sign(kind,token){const r=await request(media,"POST",{kind,fileName:kind+".png",byteSize:png.length},token);requireStatus(r,201,kind+" sign");assert.equal(new URL(r.body.data.uploadUrl).origin,api);return r.body.data;}
async function upload(signed){const form=new FormData();for(const [k,v] of Object.entries(signed.fields))form.set(k,v);form.set("file",new Blob([png],{type:"image/png"}),"synthetic.png");const r=await fetch(signed.uploadUrl,{method:"POST",body:form});assert.equal(r.status,200,"fake provider upload");}
const finalize=(kind,signed,token)=>request(media+"/finalize","POST",{kind,publicId:signed.publicId,uploadToken:signed.uploadToken},token);
async function publishStory(ids,title,cover){
  const {reporter,publisher,admin}=ids.tokens;
  const create=await request(news,"POST",{title,author:"Synthetic reporter",categoryId:ids.newsCategory,content:"<p>Matrix editorial copy</p>",metaDescription:"Synthetic editorial copy",thumbnailUrl:cover.url,thumbnailPublicId:cover.publicId,thumbnailAltText:"Synthetic shared editorial image"},reporter);
  requireStatus(create,201,"create story");const id=create.body.data.id,path=news+"/"+id;
  requireStatus(await request(publicNews+"/"+id),404,"draft is not public");
  const submit=await request(path+"/submit","POST",{newsId:id,version:1},reporter);requireStatus(submit,200,"reporter submits exact revision");
  requireStatus(await request(path+"/approve","POST",{newsId:id,version:1},reporter),403,"reporter cannot self-publish");
  requireStatus(await request(path+"/approve","POST",{newsId:id,version:1},admin),403,"catalog administrator cannot publish");
  const approved=await request(path+"/approve","POST",{newsId:id,version:1},publisher);requireStatus(approved,200,"distinct interactive publisher approves");
  const live=await request(publicNews+"/"+id);requireStatus(live,200,"published story becomes public");assert.equal(live.body.data.title,title);assert.equal(live.body.data.thumbnailUrl,cover.url);
  check(true,"reporter draft → exact human approval → public article: "+title);
  return {id,title};
}
async function adminToggle(session,on){
  await cdp("Page.bringToFront",{},session);
  await ready(session,!on);await click(session,sw);await modal(session,on?"Show products on NMDC Feed?":"Hide products on NMDC Feed?");
  await clickText(session,on?"Show products":"Hide products");await ready(session,on);
  const r=await request("/api/v1/public/catalog-settings");requireStatus(r,200,"persisted visibility");assert.equal(r.body.data.showProducts,on);
}
async function publicState(reader,ids,visible,story){
  const before=await info();
  await until(async()=>{const r=await fetch(site+"/");return r.ok&&(await r.text()).includes(story.title);},"public homepage news revalidated");
  await nav(reader,site+"/");await until(()=>has(reader,story.title),"public homepage news");
  check(await evaluate(reader,`Boolean(document.querySelector('header a[href="/products"]'))===${visible}&&Boolean(document.querySelector('footer a[href="/products"]'))===${visible}`),"reader navigation/footer "+(visible?"ON":"OFF"));
  check((await has(reader,"Matrix approved general product"))===visible,"homepage cards "+(visible?"ON":"OFF"));
  for(const path of ["/products","/products/"+ids.eligible]){
    const r=await fetch(site+path);const html=await r.text();
    check(r.status===(visible?200:404),"actual SSR status "+path+" "+(visible?"ON":"OFF"));
    check(html.includes("Matrix approved general product")===visible,"SSR data gate "+path);
    if(!visible)check(/noindex/.test(html),"hidden URL noindex");
  }
  for(const id of [ids.draft,ids.inactive,ids.legacy]){
    const r=await fetch(site+"/products/"+id);check(r.status===404,"private product direct 404 "+id);
  }
  const xml=await(await fetch(site+"/sitemap.xml")).text();
  check(xml.includes(site+"/products/"+ids.eligible+"</loc>")===visible,"warmed sitemap eligibility follows switch");
  check([ids.draft,ids.inactive,ids.legacy].every(id=>!xml.includes(site+"/products/"+id+"</loc>")),"sitemap no private products");
  const article=await fetch(site+"/news/"+story.id);check(article.status===200&&(await article.text()).includes(story.title),"public news detail remains usable");
  if(!visible){const after=await info();check(after.publicCatalogReads===before.publicCatalogReads,"zero public catalog data requests on OFF/outage");}
}
async function assertNonAdminSettings(ids){
  for(const key of [null,"reporter","editor","publisher"]){
    const token=key?ids.tokens[key]:undefined;
    for(const method of ["GET","PUT"]){const r=await request(settingsApi,method,method==="PUT"?{showProducts:true}:undefined,token);requireStatus(r,key?403:401,"settings "+key+" "+method);}
  }
  check(true,"anonymous, reporter, product editor and publisher cannot read/write admin settings");
}
async function verifyApiOff(ids){
  for(const path of publicPaths(ids))await assertOff(path);
  const reads=[catalog,catalog+"/"+ids.eligible,categories,categories+"/options",categories+"/"+ids.category,feed];
  for(const path of reads){
    await assertOff(path,"GET",undefined,ids.tokens.editor);
    requireStatus(await request(path),401,"anonymous admin route");
    requireStatus(await request(path,"GET",undefined,ids.tokens.reporter),403,"reporter catalog route");
  }
  const before=await getSnapshot("");
  const current=before.products.find(p=>p.id===ids.eligible);
  const draft=before.products.find(p=>p.id===ids.draft);
  const cat=(await getSnapshot("")).categories.find(c=>c.id===ids.category);
  for(const [path,method,body] of [
    [catalog,"POST",{name:"Blocked legacy"}],[catalog+"/"+ids.eligible,"PUT",{name:"Blocked"}],
    [catalog+"/general","POST",{name:"Blocked general"}],[catalog+"/general/"+ids.eligible,"PUT",{name:"Blocked",expectedUpdatedAt:current.updatedAt}],
    [catalog+"/"+ids.eligible,"DELETE",undefined],[catalog+"/general/"+ids.draft+"/publish","POST",{expectedUpdatedAt:draft.updatedAt}],
    [categories,"POST",{name:"Blocked"}],[categories+"/"+ids.category,"PATCH",{status:false,expectedUpdatedAt:cat.updatedAt}],[categories+"/"+ids.category,"DELETE",undefined],
    [media,"POST",{kind:"product-image",fileName:"blocked.png",byteSize:png.length}],
  ]) await assertOff(path,method,body,ids.tokens.editor);
  check(true,"OFF direct vendor, product, category, publication and media routes deny authorized editor; anonymous/reporter denied independently");
}
async function verifyApiOn(ids){
  for(const path of publicPaths(ids)){const r=await request(path);requireStatus(r,200,path);assert.equal(r.headers.get("cache-control"),"no-store");}
  const publicList=(await request("/api/v1/public/products")).body.data;
  check(publicList.length===1&&publicList[0].id===ids.eligible&&!JSON.stringify(publicList).includes("MATRIX_PRIVATE"),"only eligible general product publicly visible");
  const editor=ids.tokens.editor;
  for(const path of [catalog,catalog+"/"+ids.eligible,categories,categories+"/options",feed])requireStatus(await request(path,"GET",undefined,editor),200,path);
  const r=await request(feed,"GET",undefined,editor);
  check(r.status===200&&r.body.data.some(p=>p.id===ids.legacy&&p.indication==="MATRIX_PRIVATE_LEGACY")&&!Object.hasOwn(r.body.data[0],"catalogEligible")&&r.headers.get("cache-control")==="no-store","legacy feed ON authorized existing clinical contract retained, no-store");
  requireStatus(await request(feed),401,"anonymous legacy feed");requireStatus(await request(feed,"GET",undefined,ids.tokens.reporter),403,"reporter legacy feed");
}
let admin,reporter,editor,reader;
try{
  await until(async()=>(await fetch(api+"/__catalog67")).ok,"fixture");
  await until(async()=>(await fetch(dashboard+"/dashboard/")).ok,"CMS");
  await until(async()=>(await fetch(site)).ok,"public Next");
  await until(async()=>(await fetch("http://127.0.0.1:9288/json/version")).ok,"Chrome");
  const version=await(await fetch("http://127.0.0.1:9288/json/version")).json();console.log(version.Browser);
  ws=new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true})});
  ws.addEventListener("message",event=>{
    const msg=JSON.parse(event.data);
    if(msg.method==="Fetch.requestPaused"){
      const url=msg.params.request.url;
      const action=url.startsWith("https://matrix67.invalid/")?cdp("Fetch.fulfillRequest",{requestId:msg.params.requestId,responseCode:200,responseHeaders:[{name:"Content-Type",value:"image/svg+xml"}],body:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 96"><rect width="128" height="96" fill="#e6edf5"/><rect x="35" y="20" width="58" height="58" rx="10" fill="#163a60"/></svg>').toString("base64")},msg.sessionId):cdp("Fetch.failRequest",{requestId:msg.params.requestId,errorReason:"BlockedByClient"},msg.sessionId);
      void action.catch(()=>{});
    }
    if(msg.method==="Runtime.exceptionThrown")exceptions.push(msg.params.exceptionDetails?.exception?.description??msg.params.exceptionDetails?.text);
    const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);if(msg.error)p.reject(Error(msg.error.message));else p.resolve(msg.result);
  });

  const ids=await info(),tokens=ids.tokens;
  if(process.env.LAUNCH_ROLE_ADMIN_DIAGNOSTIC==="1"){
    assert.equal(process.env.LAUNCH_ROLE_MATRIX,"1");
    admin=await session(tokens.admin);
    await nav(admin,settings);await ready(admin,false);
    await adminToggle(admin,true);
    await verifyLaunchRoles({ids,visible:true,request,session,cdp,evaluate,until,check,dashboard,site,shot,roleScope:"admin"});
    await nav(admin,settings);await adminToggle(admin,false);
    await verifyLaunchRoles({ids,visible:false,request,session,cdp,evaluate,until,check,dashboard,site,shot,roleScope:"admin"});
    check(exceptions.length===0,"no unexpected browser runtime exception");
    console.log("S76 focused admin-only diagnostic complete (ON/OFF); not a full catalog or role suite");
  } else {
  admin=await session(tokens.admin);editor=await session(tokens.editor,390);reporter=await session(tokens.reporter);reader=await session(null);
  await assertNonAdminSettings(ids);
  await nav(admin,settings);await ready(admin,false);
  await nav(reporter,settings);await until(()=>has(reporter,"Forbidden"),"reporter settings denied");
  await nav(editor,settings);await until(()=>has(editor,"Forbidden"),"product editor settings denied");
  await adminToggle(admin,true);
  await verifyApiOn(ids);
  if(process.env.LAUNCH_ROLE_MATRIX==="1")await verifyLaunchRoles({ids,visible:true,request,session,cdp,evaluate,until,check,dashboard,site,shot});
  // Historical shared object was placed in an approved product by synthetic
  // fixture seed; publish a real reviewed story referencing the same asset.
  const original=await publishStory(ids,"Matrix ON shared news",{url:ids.sharedUrl,publicId:ids.sharedPublicId});
  const snap=await getSnapshot(original.id);
  check(snap.products.length===4&&snap.uses.some(use=>use.sourceUrl===ids.sharedUrl)&&snap.products.find(p=>p.id===ids.eligible).images[0].imageUrl===ids.sharedUrl,"shared image/asset linked from product and approved news");
  console.log("Synthetic fixture IDs "+JSON.stringify({products:snap.products.map(p=>({id:p.id,categoryId:p.categoryId,publicationStatus:p.publicationStatus,isActive:p.isActive,images:p.images.map(image=>image.id)})),news:original.id,sharedAsset:ids.sharedAsset}));
  await publicState(reader,ids,true,original);
  await shot(reader,"reader-on");
  await nav(reporter,dashboard+"/dashboard/products");await until(()=>has(reporter,"Forbidden"),"reporter catalog forbidden ON");
  await nav(reporter,dashboard+"/dashboard/news");await until(()=>has(reporter,original.title),"reporter newsroom ON");
  await nav(editor,dashboard+"/dashboard/products");await until(()=>has(editor,"Matrix approved general product"),"product editor list ON");
  await nav(editor,dashboard+"/dashboard/products/"+ids.eligible+"/edit");await until(()=>evaluate(editor,`document.querySelector("#product-name")&&!document.querySelector("#product-name").disabled`),"editor general form ON");
  await evaluate(editor,'document.querySelector("#product-name").focus()');await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"a",code:"KeyA",modifiers:2,windowsVirtualKeyCode:65},editor);await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"a",code:"KeyA",modifiers:2,windowsVirtualKeyCode:65},editor);await cdp("Input.insertText",{text:"Matrix unsaved editor text"},editor);
  await until(()=>evaluate(editor,'document.querySelector("#product-name").value==="Matrix unsaved editor text"'),"dirty editor form");
  const signedProduct=await sign("product-image",tokens.editor);await upload(signedProduct);
  const pendingStats=await info();
  await nav(reader,site+"/");await until(()=>has(reader,"Matrix approved general product"),"warm public home");
  await fault({failPurge:true});await adminToggle(admin,false);
  await cdp("Page.bringToFront",{},editor);await until(()=>has(editor,"Catalog unavailable"),"dirty editor detects OFF");
  check(await evaluate(editor,'document.querySelector("#product-name").value==="Matrix unsaved editor text"&&document.querySelector("#product-name").disabled'),"dirty editor form preserved, write disabled");
  await shot(editor,"editor-off");
  const beforePause=await info();await sleep(6000);const afterPause=await info();
  check(afterPause.adminCatalogReads===beforePause.adminCatalogReads&&afterPause.catalogWrites===beforePause.catalogWrites,"paused editor sends no new catalog reads or writes");
  const denied=await finalize("product-image",signedProduct,tokens.editor);requireStatus(denied,404,"ON-issued upload finalize OFF");assert.equal(denied.body.code,"CATALOG_UNAVAILABLE");
  check(JSON.stringify(providers(await info()))===JSON.stringify(providers(pendingStats)),"OFF finalize denied before provider read, lookup, delete or extra upload");
  await verifyApiOff(ids);
  if(process.env.LAUNCH_ROLE_MATRIX==="1")await verifyLaunchRoles({ids,visible:false,request,session,cdp,evaluate,until,check,dashboard,site,shot});
  assert.deepEqual(await getSnapshot(original.id),snap);check(true,"all original product/image/category/publication/legacy fields and shared asset/news references unchanged OFF");
  await nav(admin,dashboard+"/dashboard/products");await until(()=>has(admin,"Catalog unavailable"),"admin direct product route OFF");
  await nav(admin,dashboard+"/dashboard/product-categories");await until(()=>has(admin,"Catalog unavailable"),"admin direct category route OFF");
  await nav(reporter,dashboard+"/dashboard/products");await until(()=>has(reporter,"Forbidden"),"reporter direct product forbidden OFF");
  // Previously loaded home catalog link must navigate to fresh OFF response.
  const warmAnchor='footer a[href="/products"]';
  await cdp("Page.bringToFront",{},reader);
  await evaluate(reader,`document.querySelector(${JSON.stringify(warmAnchor)}).scrollIntoView({block:"center",inline:"nearest",behavior:"instant"})`);
  let warmLinkPoint;
  await until(async()=>Boolean(warmLinkPoint=await evaluate(reader,`(()=>{const a=document.querySelector(${JSON.stringify(warmAnchor)});if(!a)return null;const r=a.getBoundingClientRect(),style=getComputedStyle(a),x=r.left+r.width/2,y=r.top+r.height/2;return r.width>0&&r.height>0&&style.visibility==="visible"&&style.display!=="none"&&x>=0&&x<innerWidth&&y>=0&&y<innerHeight&&a.contains(document.elementFromPoint(x,y))?{x,y}:null})()`)),"visible warm footer link to settle");
  check(warmLinkPoint,"warm catalog footer link is visibly actionable");
  await evaluate(reader,`document.addEventListener("click",e=>{const a=e.target.closest("a");if(a?.getAttribute("href")==="/products"){sessionStorage.setItem("visibleCatalogClick",JSON.stringify({trusted:e.isTrusted,href:a.getAttribute("href"),tag:a.tagName}))}},{capture:true});true`);
  check(await evaluate(reader,`(()=>{const a=document.querySelector(${JSON.stringify(warmAnchor)});a.focus({preventScroll:true});return document.activeElement===a})()`),"visible footer anchor keyboard focused");
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Enter",code:"Enter",windowsVirtualKeyCode:13,text:"\r",unmodifiedText:"\r"},reader);
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Enter",code:"Enter",windowsVirtualKeyCode:13},reader);
  await until(()=>evaluate(reader,`location.pathname==="/products" && Boolean(document.querySelector('main [data-reader-state="missing"]')?.innerText.includes("Artikel tidak tersedia"))`),"warm catalog link localized 404 OFF");
  const clickRecord=await evaluate(reader,'JSON.parse(sessionStorage.getItem("visibleCatalogClick")||"null")');
  check(clickRecord?.trusted===true&&clickRecord.href==="/products"&&clickRecord.tag==="A","visible footer keyboard generated a trusted real anchor click");
  const warmOffResponse=await fetch(site+"/products",{redirect:"manual"});const warmOffHtml=await warmOffResponse.text();
  check(warmOffResponse.status===404 && /noindex/.test(warmOffHtml) && warmOffHtml.includes("Artikel tidak tersedia") && !warmOffHtml.includes("Matrix approved general product") && !warmOffHtml.includes("MATRIX_PRIVATE"),"warm catalog OFF HTTP404 and no private or eligible product payload");
  const warm=await cdp("Page.getNavigationHistory",{},reader);
  await cdp("Page.navigateToHistoryEntry",{entryId:warm.entries[warm.currentIndex-1].id},reader);
  await until(async()=>await has(reader,original.title)&&!await has(reader,"Matrix approved general product"),"warm Back reload hidden home");
  check(!await evaluate(reader,`!!document.querySelector('header a[href="/products"],footer a[href="/products"]')`),"warm Back removes catalog shell");
  await publicState(reader,ids,false,original);await shot(reader,"reader-off");
  await fault({});
  const newsSign=await sign("news-image",tokens.reporter);await upload(newsSign);
  const finalized=await finalize("news-image",newsSign,tokens.reporter);requireStatus(finalized,201,"editorial finalize OFF");assert.ok(finalized.body.data.assetId);
  check(true,"reporter uploads/finalizes editorial image while catalog OFF");
  const offStory=await publishStory(ids,"Matrix OFF reviewed news",{url:finalized.body.data.url,publicId:finalized.body.data.publicId});
  const usage=await request("/api/v1/admin/media/assets/"+finalized.body.data.assetId+"/usage","GET",undefined,tokens.reporter);requireStatus(usage,200,"reporter media usage OFF");assert.ok(usage.body.data.some(row=>row.newsId===offStory.id));
  await nav(reporter,dashboard+"/dashboard/news");await until(()=>has(reporter,offStory.title),"reporter newsroom OFF");await shot(reporter,"reporter-off");
  await publicState(reader,ids,false,offStory);
  assert.deepEqual(await getSnapshot(original.id),snap);check(true,"news publication and new asset did not alter original shared asset/product assignments");
  // ON recovery after failed purge, no unwanted record modifications.
  await nav(admin,settings);await ready(admin,false);await adminToggle(admin,true);
  await cdp("Page.bringToFront",{},editor);await until(()=>evaluate(editor,'document.querySelector("#product-name")&&!document.querySelector("#product-name").disabled'),"dirty editor ON");
  check(await evaluate(editor,'document.querySelector("#product-name").value==="Matrix unsaved editor text"'),"ON restores previously admitted dirty editor form");
  await verifyApiOn(ids);assert.deepEqual(await getSnapshot(original.id),snap);check(true,"exact original rows and shared references after ON restore");
  const completed=await finalize("product-image",signedProduct,tokens.editor);requireStatus(completed,201,"pending signed product media may finalize after ON");assert.ok(completed.body.data.productImageReceipt);
  check((await info()).providerDeletes===0,"no shared object was destroyed");
  await publicState(reader,ids,true,offStory);
  // Actual stored setting read permission revoked in isolated database; gates fail closed.
  await fault({settingFault:true});
  await verifyApiOff(ids);await publicState(reader,ids,false,offStory);
  assert.deepEqual(await getSnapshot(original.id),snap);check(true,"setting DB outage preserves exact original catalog rows");
  await fault({});await verifyApiOn(ids);await publicState(reader,ids,true,offStory);
  const finalStory=await publishStory(ids,"Matrix restored ON reviewed news",{url:ids.sharedUrl,publicId:ids.sharedPublicId});
  const final=await getSnapshot(original.id);
  check(JSON.stringify(final.products)===JSON.stringify(snap.products)&&JSON.stringify(final.categories)===JSON.stringify(snap.categories)&&JSON.stringify(final.asset)===JSON.stringify(snap.asset),"final catalog products, category assignments and shared asset exactly unchanged");
  check(JSON.stringify(final.news)===JSON.stringify(snap.news)&&JSON.stringify(final.uses)===JSON.stringify(snap.uses),"original approved news and shared placements preserved after second news publication");
  await publicState(reader,ids,true,finalStory);
  check((await info()).providerDeletes===0,"all provider objects preserved across complete matrix");
  check(exceptions.length===0,"no unexpected browser runtime exception");
  console.log("Catalog acceptance matrix complete");
  }

}catch(error){
  for(const [label,s] of [["admin",admin],["editor",editor],["reporter",reporter],["reader",reader]])if(s){try{console.log("Diagnostic "+label,await evaluate(s,'({url:location.href,text:document.body.innerText.slice(0,1500)})'));await shot(s,"diagnostic-"+label)}catch{}}
  throw error;
}finally{
  if(ws)ws.close();
  try{process.kill(-chrome.pid,"SIGTERM")}catch{}
  await sleep(300);await rm(profile,{recursive:true,force:true});
}
