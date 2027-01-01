// Local disposable DB/API and actual production public-site build.
// Start the fixture and built apps on loopback before running this script.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
const api="http://127.0.0.1:8185", dashboard="http://127.0.0.1:4185", site="http://127.0.0.1:5173";
assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const db=new URL(process.env.DATABASE_URL);assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/catalog66_[a-z0-9_]+$/);
const profile=await mkdtemp(join(tmpdir(),"catalog66-")),output=process.env.RUNNER_TEMP??"/tmp";
await mkdir(output,{recursive:true});
const chrome=spawn(process.env.CHROME_BIN??"/usr/bin/google-chrome-stable",["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9288",`--user-data-dir=${profile}`,"about:blank"],{stdio:"ignore",detached:true});
let ws,seq=0;const pending=new Map(),exceptions=[];
const check=(v,name)=>{assert.ok(v,name);console.log("PASS "+name)};
async function until(fn,name,ms=30000){const end=Date.now()+ms;while(Date.now()<end){try{if(await fn())return}catch{}await sleep(100)}throw Error("Timeout: "+name)}
function cdp(method,params={},sessionId){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timeout"))},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}))})}
async function evaluate(s,expression){const r=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},s);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
async function request(path,method="GET",body,token){const r=await fetch(api+path,{method,headers:{Origin:dashboard,...(body!==undefined?{"Content-Type":"application/json"}:{}),...(token?{Cookie:"dx_session="+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>null)}}
const info=async()=>(await request("/__catalog66")).body;
const fault=async(body)=>request("/__catalog66","POST",body);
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
async function nav(s,url){await cdp("Page.navigate",{url:"about:blank"},s);await until(()=>evaluate(s,`location.href==="about:blank"`),"unloaded");await cdp("Page.navigate",{url},s);await until(()=>evaluate(s,`location.href===${JSON.stringify(url)}`),"route "+url);}
async function shot(s,name,selector){
  if(selector) await evaluate(s,`(()=>{const node=document.querySelector(${JSON.stringify(selector)});window.scrollTo({top:window.scrollY+node.getBoundingClientRect().top-80,behavior:"instant"})})()`);
  // Let scroll/reveal animations finish so screenshots show readable settled UI.
  await sleep(2300);
  await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));
}

const image=(color)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"><rect width="240" height="160" fill="#e9eef4"/><rect x="75" y="35" width="90" height="90" rx="12" fill="${color}"/></svg>`).toString("base64");
async function press(s,key,code=key,n=13){await cdp("Input.dispatchKeyEvent",{type:"keyDown",key,code,windowsVirtualKeyCode:n,text:key==="Enter"?"\r":undefined},s);await cdp("Input.dispatchKeyEvent",{type:"keyUp",key,code,windowsVirtualKeyCode:n},s);}
async function click(s,selector){await evaluate(s,`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)throw Error("missing "+${JSON.stringify(selector)});el.click()})()`)}
async function clickLink(s,label,scope="document"){await evaluate(s,`(()=>{const link=[...${scope}.querySelectorAll("a")].find(a=>a.textContent.trim()===${JSON.stringify(label)});if(!link)throw Error("missing link "+${JSON.stringify(label)});link.click()})()`)}
async function waitRoute(s,part){await until(()=>evaluate(s,`location.href.includes(${JSON.stringify(part)})&&document.readyState!=="loading"`),"route "+part)}
async function get(path){const r=await fetch(site+path);return {status:r.status,html:await r.text(),url:r.url}}
const count=(s)=>evaluate(s,`document.querySelectorAll("#portfolio article").length`);
function noClinical(html){return !/PRIVATE_CLINICAL_FIXTURE|PRIVATE_COMPOSITION_FIXTURE|specific pack presentation|Product Safety Information/i.test(html);}
async function toggle(token,showProducts){const r=await request("/api/v1/admin/catalog-settings","PUT",{showProducts},token);assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.data.showProducts,showProducts)}
async function hidden(reader,ids){
  const before=await info();
  const home=await get("/");check(home.status===200&&home.html.includes("Synthetic Catalog Reader News")&&!home.html.includes("Fixture General 08"),"hidden homepage retains news and no product payload");
  for(const path of ["/products","/products/"+ids.items[0],"/products/"+ids.external]){
    const r=await get(path);check(r.status===404&&/noindex/.test(r.html)&&!r.html.includes("Fixture General 01")&&!r.html.includes("Fixture External Only"),"hidden 404/noindex "+path);
  }
  const xml=await get("/sitemap.xml");check(!xml.html.includes(site+"/products")&&xml.html.includes("synthetic-catalog-reader-news"),"hidden sitemap removes catalog and retains news");
  await nav(reader,site+"/news/synthetic-catalog-reader-news");await until(()=>has(reader,"Synthetic Catalog Reader News"),"reader news");
  check(!await evaluate(reader,`!!document.querySelector('header a[href="/products"],footer a[href="/products"]')`),"hidden header and footer omit catalog");
  check((await info()).productReads===before.productReads&&(await info()).categoryReads===before.categoryReads,"zero catalog data reads for hidden SSR routes");
}
let desktop,mobile;
try{
  await until(async()=>(await fetch(api+"/__catalog66")).ok,"fixture");
  await until(async()=>(await fetch(site)).ok,"public Next");
  await until(async()=>(await fetch("http://127.0.0.1:9288/json/version")).ok,"Chrome");
  const version=await(await fetch("http://127.0.0.1:9288/json/version")).json();console.log(version.Browser);
  ws=new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true})});
  ws.addEventListener("message",event=>{
    const msg=JSON.parse(event.data);
    if(msg.method==="Fetch.requestPaused"){
      const url=msg.params.request.url;
      const promise=url.startsWith("https://catalog66.invalid/")?cdp("Fetch.fulfillRequest",{requestId:msg.params.requestId,responseCode:200,responseHeaders:[{name:"Content-Type",value:"image/svg+xml"}],body:image(url.includes("secondary")?"#bb2c24":"#163a60")},msg.sessionId):cdp("Fetch.failRequest",{requestId:msg.params.requestId,errorReason:"BlockedByClient"},msg.sessionId);
      void promise.catch(()=>{});
    }
    if(msg.method==="Runtime.exceptionThrown")exceptions.push(msg.params.exceptionDetails?.exception?.description??msg.params.exceptionDetails?.text);
    const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);if(msg.error)p.reject(Error(msg.error.message));else p.resolve(msg.result);
  });

  const ids=await info(),{token,items,external,categoryA,categoryB,unavailable}=ids;
  desktop=await session(null);mobile=await session(null,390);
  await hidden(desktop,ids);
  await toggle(token,true);
  await nav(desktop,site+"/");await until(()=>has(desktop,"Fixture External Only"),"homepage exposes external eligible");
  check(await evaluate(desktop,`!!document.querySelector('header a[href="/products"]')&&!!document.querySelector('footer a[href="/products"]')`),"ON header/footer catalog links");
  check(await evaluate(desktop,`!!(document.querySelector("#news").compareDocumentPosition(document.querySelector("#products"))&Node.DOCUMENT_POSITION_FOLLOWING)`),"homepage products follow news");
  check(await has(desktop,"Synthetic Catalog Reader News"),"ON homepage retains editorial lead");
  check(await evaluate(desktop,`!!document.querySelector('a[href="/products/${external}"]')`),"homepage external product canonical numeric link");
  await click(desktop,'header a[href="/products"]');await waitRoute(desktop,"/products");await until(()=>count(desktop).then(n=>n===6),"first listing page");
  check(await has(desktop,"Fixture External Only"),"external-only product visible in listing");
  check(await evaluate(desktop,`[...document.querySelectorAll("#portfolio article a")].every(a=>a.getAttribute("aria-label")?.startsWith("View Product Information: "))`),"each product link has a distinct descriptive accessible label");
  check(await evaluate(desktop,`!!document.querySelector('nav[aria-label="Product categories"] a[aria-current="true"]')`),"all category selected accessible name");
  check(await evaluate(desktop,`!!document.querySelector('[aria-label="Previous page"][aria-disabled="true"]:not(a)')`),"first page previous control not focusable link");
  check(noClinical((await get("/products")).html),"listing omits legacy/copy");
  const cats=await evaluate(desktop,`[...document.querySelectorAll('nav[aria-label="Product categories"] a')].map(a=>a.textContent.trim())`);
  check(JSON.stringify(cats)===JSON.stringify(["All","Fixture Accessories","Fixture Equipment"]),"filters only categories with eligible products of either source");
  await shot(desktop,"desktop-catalog","#portfolio");
  await click(desktop,`nav[aria-label="Product categories"] a[href*="categoryId=${categoryA}"]`);await waitRoute(desktop,"categoryId="+categoryA);
  await until(()=>evaluate(desktop,`document.querySelector('nav[aria-label="Product categories"] a[aria-current="true"]').textContent.trim()==="Fixture Equipment"`),"active category chip");
  check(await count(desktop)===6&&!await has(desktop,"Fixture External Only"),"category preserves six results without other category");
  // Real search control: keyboard Enter on the input, preserving category and resetting page.
  await evaluate(desktop,`document.querySelector("#product-search").focus()`);
  await cdp("Input.insertText",{text:"Fixture General"},desktop);await press(desktop,"Enter");
  await waitRoute(desktop,"q=Fixture+General");await until(()=>count(desktop).then(n=>n===6),"filtered first page");
  check(await evaluate(desktop,`new URL(location.href).searchParams.get("categoryId")==="${categoryA}"`),"search preserves selected category");
  await evaluate(desktop,`document.querySelector('nav[aria-label="Product pagination"] a[aria-label="Next page"]').focus()`);await press(desktop,"Enter");
  await waitRoute(desktop,"page=2");await until(()=>count(desktop).then(n=>n===2),"filtered second page");
  check(await evaluate(desktop,`new URL(location.href).searchParams.get("q")==="Fixture General"&&document.querySelector('nav[aria-label="Product pagination"] [aria-current="page"]').textContent.trim()==="2"`),"page 2 preserves search and accessible current page");
  check(await evaluate(desktop,`!!document.querySelector('[aria-label="Next page"][aria-disabled="true"]:not(a)')`),"last page next is not a link");
  const firstLink=await evaluate(desktop,`document.querySelector("#portfolio article a").href`);
  await click(desktop,"#portfolio article a");await waitRoute(desktop,new URL(firstLink).pathname);
  await until(()=>has(desktop,"Description"),"detail opens from filtered results");
  const history=await cdp("Page.getNavigationHistory",{},desktop);
  await cdp("Page.navigateToHistoryEntry",{entryId:history.entries[history.currentIndex-1].id},desktop);await waitRoute(desktop,"page=2");await until(()=>count(desktop).then(n=>n===2),"browser Back restores filtered page");
  check(await evaluate(desktop,`document.querySelector("#product-search").value==="Fixture General"&&new URL(location.href).searchParams.has("categoryId")`),"Back retains query category page");
  await nav(mobile,site+"/products?categoryId="+categoryA+"&q=Fixture+General&page=2");await until(()=>count(mobile).then(n=>n===2),"mobile filtered page");
  check(await evaluate(mobile,`document.documentElement.scrollWidth<=innerWidth+1`),"mobile catalog fits viewport");
  await click(mobile,'button[aria-label="Open menu"]');await until(()=>evaluate(mobile,`[...document.querySelectorAll('a[href="/products"]')].some(a=>a.getBoundingClientRect().width>0&&getComputedStyle(a).visibility!=="hidden")`),"mobile menu product link");
  await press(mobile,"Escape","Escape",27);
  check(await evaluate(mobile,`document.querySelector('button[aria-label="Open menu"]').getAttribute("aria-expanded")==="false"`),"mobile nav Escape closes");
  await shot(mobile,"mobile-list","#portfolio");
  await nav(mobile,site+"/products/"+items[0]);await until(()=>has(mobile,"Fixture General 01"),"mobile detail");
  await until(()=>evaluate(mobile,`[...document.querySelectorAll("img")].some(i=>i.src.includes("primary-1.png")&&i.naturalWidth>0)`),"primary image loaded");
  check(await evaluate(mobile,`document.querySelector('button[aria-pressed="true"]').getAttribute("aria-label").includes("image 1")`),"primary selected first with accessible state");
  await evaluate(mobile,`document.querySelector('button[aria-label="Show Fixture General 01 image 2"]').focus()`);await press(mobile,"Enter");
  await until(()=>evaluate(mobile,`document.querySelector('button[aria-label="Show Fixture General 01 image 2"]').getAttribute("aria-pressed")==="true"`),"keyboard image selection");
  check(await evaluate(mobile,`[...document.querySelectorAll("img")].some(i=>i.src.includes("secondary-1.png") && i.alt==="Fixture General 01")`),"detail gallery keyboard switches selected image");
  check(await has(mobile,"General product description 1")&&await has(mobile,"reusable equipment"),"general description rendered");
  check(await evaluate(mobile,`!window.__fixtureLeak&&document.documentElement.scrollWidth<=innerWidth+1`),"detail sanitized and mobile fits");
  await shot(mobile,"mobile-detail");await shot(mobile,"mobile-description","#product-description");
  const detail=await get("/products/"+items[0]);
  check(detail.status===200&&detail.html.includes(`href="${site}/products/${items[0]}"`)&&detail.html.includes('property="og:title"')&&detail.html.includes("General product description 1")&&noClinical(detail.html),"detail canonical/social metadata and no clinical data");
  for(const id of [...unavailable,"9223372036854775808","bad","0"]){const r=await get("/products/"+id);check(r.status===404&&/noindex/.test(r.html),"invalid or ineligible detail 404 "+id)}
  const noResults=await get("/products?q=not-a-real-item");check(noResults.status===200&&noResults.html.includes("No published products found")&&noResults.html.includes("Clear filters"),"empty search with clear filters");
  const excessive=await get("/products?q=Fixture+General&categoryId="+categoryA+"&page=999");check(excessive.status===200&&excessive.url.includes("page=2"),"out-of-range page redirects to last matching page");
  const xml=await get("/sitemap.xml");check([...items,external].every(id=>xml.html.includes(site+"/products/"+id+"</loc>"))&&!unavailable.some(id=>xml.html.includes(site+"/products/"+id+"</loc>")),"sitemap lists exactly eligible product URLs");
  // Deliberately warm prior detail then change through allowed API while
  // cache revalidation fails, and verify no stale product projections.
  const adminRow=(await request("/api/v1/admin/products/"+items[0],"GET",undefined,token)).body.data;
  const changed=await request("/api/v1/admin/products/general/"+items[0],"PUT",{name:"Fixture Renamed General",expectedUpdatedAt:adminRow.updatedAt},token);assert.equal(changed.status,200,JSON.stringify(changed.body));
  const fresh=await get("/products/"+items[0]);check(fresh.html.includes("Fixture Renamed General")&&!fresh.html.includes("Fixture General 01"),"warm detail fresh despite failed revalidation");
  check((await info()).purges>=2,"actual backend revalidation failure exercised");
  const category=(await request("/api/v1/admin/product-categories/"+categoryA,"GET",undefined,token)).body.data;
  const deactivated=await request("/api/v1/admin/product-categories/"+categoryA,"PATCH",{status:false,expectedUpdatedAt:category.updatedAt},token);
  assert.equal(deactivated.status,200,JSON.stringify(deactivated.body));
  check((await get("/products/"+items[0])).status===404,"warm product detail disappears when its category deactivates");
  const hiddenCategory=await get("/products?categoryId="+categoryA);
  check(hiddenCategory.html.includes("Selected category is not available")&&hiddenCategory.html.includes("No published products found"),"deactivated category cannot expose cached filter results");
  check(!(await get("/sitemap.xml")).html.includes(site+"/products/"+items[0]+"</loc>"),"deactivated category products removed from warm sitemap");
  const on=await request("/api/v1/admin/product-categories/"+categoryA,"PATCH",{status:true,expectedUpdatedAt:deactivated.body.data.updatedAt},token);
  assert.equal(on.status,200);check((await get("/products/"+items[0])).html.includes("Fixture Renamed General"),"reactivated category restores current product");
  await fault({productFault:true});
  const outage=await get("/products");check(outage.status===200&&outage.html.includes("Products are temporarily unavailable")&&!outage.html.includes("Fixture External Only"),"local listing outage no stale results");
  const outageDetail=await get("/products/"+items[0]);check(outageDetail.status===200&&outageDetail.html.includes("Product temporarily unavailable")&&/noindex/.test(outageDetail.html)&&!outageDetail.html.includes("Fixture Renamed General"),"detail outage no stale metadata or content");
  const outageHome=await get("/");check(outageHome.html.includes("Synthetic Catalog Reader News")&&outageHome.html.includes("Product catalog temporarily unavailable"),"catalog outage leaves homepage news usable");
  const outageXML=await get("/sitemap.xml");check(!outageXML.html.includes(site+"/products/"+items[0])&&outageXML.html.includes("synthetic-catalog-reader-news"),"product outage omits stale sitemap detail URLs");
  await nav(desktop,site+"/products");await until(()=>has(desktop,"Products are temporarily unavailable"),"list retry UI");await shot(desktop,"catalog-error","#portfolio");
  await fault({categoryFault:true});
  const catOutage=await get("/products");check(catOutage.html.includes("Categories are temporarily unavailable")&&catOutage.html.includes("Fixture External Only"),"category outage allows healthy product list");
  await fault({});
  await evaluate(desktop,`[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Retry products").click()`);await until(()=>count(desktop).then(n=>n===6),"retry restores catalog");
  check(true,"catalog retry restored results");
  // An already-loaded home link must not reuse a warmed client-router route.
  await nav(desktop,site+"/");await until(()=>has(desktop,"Fixture External Only"),"warm home");
  await toggle(token,false);
  const before=await info();await click(desktop,'header a[href="/products"]');await waitRoute(desktop,"/products");await until(()=>has(desktop,"Page not found"),"warm link rechecks OFF");
  check((await info()).productReads===before.productReads&&(await info()).categoryReads===before.categoryReads,"warm client catalog link makes zero data reads after OFF");
  const warmHistory=await cdp("Page.getNavigationHistory",{},desktop);
  await cdp("Page.navigateToHistoryEntry",{entryId:warmHistory.entries[warmHistory.currentIndex-1].id},desktop);
  await until(async()=>await has(desktop,"Synthetic Catalog Reader News")&&!await has(desktop,"Fixture External Only"),"back restores fresh hidden home");
  check(!await evaluate(desktop,`!!document.querySelector('header a[href="/products"]')`),"Back after OFF restores news-only page and nav");
  await hidden(desktop,ids);
  await toggle(token,true);
  check((await get("/products/"+items[0])).html.includes("Fixture Renamed General"),"ON again restores latest eligible product");
  for(const visibilityFault of ["unavailable","malformed"]){await fault({visibilityFault});await hidden(desktop,ids)}
  await fault({expand:true});
  const expanded=await info();check(expanded.expanded.length===101,"101 additional synthetic categories/products seeded");
  const expandedList=await get("/products?q=Fixture+Scale+Product+101");check(expandedList.html.includes("Fixture Scale 101")&&expandedList.html.includes("Fixture Scale Product 101"),"category filters fetch beyond first 100");
  const expandedXML=await get("/sitemap.xml");check(expanded.expanded.every(id=>expandedXML.html.includes(site+"/products/"+id+"</loc>")),"sitemap paginates catalog beyond first 100");
  check(exceptions.length===0,"no browser runtime exception");
  console.log("Public catalog browser smoke complete");
}catch(error){
  if(desktop)try{console.log("Desktop diagnostic",await evaluate(desktop,`({url:location.href,text:document.body.innerText.slice(0,1800)})`));await shot(desktop,"diagnostic")}catch{}
  if(mobile)try{console.log("Mobile diagnostic",await evaluate(mobile,`({url:location.href,text:document.body.innerText.slice(0,1200)})`))}catch{}
  throw error;
}finally{
  if(ws)ws.close();
  try{process.kill(-chrome.pid,"SIGTERM")}catch{}
  await sleep(300);await rm(profile,{recursive:true,force:true});
}
