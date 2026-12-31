// Actual built dashboard + disposable local PostgreSQL API only.
// Build with VITE_API_URL=http://127.0.0.1:8185 and public/dashboard URL http://127.0.0.1:4185.
// Run with NODE_ENV=test RBAC_TEST_DATABASE=1 DATABASE_URL=<loopback media12_* DB>,
// CHROME_BIN and RUNNER_TEMP. No live credentials or provider traffic.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { openSync, closeSync } from "node:fs";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

assert.equal(process.env.NODE_ENV, "test");
assert.equal(process.env.RBAC_TEST_DATABASE, "1");
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, "127.0.0.1");
assert.match(db.pathname, /^\/cover13_[a-z0-9_]+$/);
const base = "http://127.0.0.1:4185", api = "http://127.0.0.1:8185";
const PIXEL="iVBORw0KGgoAAAANSUhEUgAAAUAAAAC0CAIAAABqhmJGAAADUUlEQVR42u3TMRGAMBQE0TigRQg2cIESnMYAJTUKaPKLcMybWQHZ/Nu2bDuAUJovAAQMQMAABAwIGICAAQgYgIABAQMQMAABAwIGIGAAAgYgYEDAAAQMQMAABAwIGEB4wP26x1iPcwrDDy7Cl+8bAjZovgIWsEHzFbAD8+UrYAfmK2ABGzRfAQvYoPkK2IH58hWwQfMVsIANmq+ABcyXr4AdmK+ABWzQfAUsYIPmK2AH5stXwA7MV8ACNmi+AhawQfMVsAPz5fuVgA2LL9+ir4ANmq+ABWzQfAXswHz5CtiB+QpYwAbNV8ACNmi+AnZgvnwFbNB8BSxgg+YrYAHz5StgB+YrYAEbNF8BC9ig+QrYgfnyFbAD8xWwgA2ar4AFbNB8BezAfPkK2KD5CljABs1XwA7Ml6+AHZivgAVs0HwFLGCD5itgB+bLV8AGzVfAAjZovgIWMF++AnZgvnwFbNB8BSxgg+YrYAfmy1fADsxXwAI2aL4CFrBB8xWwA/PlK2CD5itgARs0XwELmC/f+IANiy/foq+ADZqvgAVs0HwF7MB8+QrYgfkKWMAGzVfAAjZovgJ2YL58BWzQfAUsYIPmK2AB8+UrYAfmK2ABGzRfAQvYoPkK2IH58hWwA/MVsIANmq+ABWzQfAXswHz5Ctig+QpYwAbNV8AOzJevgB2Yr4AFbNB8BSxgg+YrYAfmy1fABs1XwAI2aL4CFjBfvgJ2YL58BWzQfAUsYIPmK2AH5stXwA7MV8ACNmi+AhawQfMVsAPz5Stgg+YrYAEbNF8BC5gv3/iADYsv36KvgA2ar4AFbNB8BezAfPkK2IH5CljABs1XwAI2aL4CdmC+fAVs0HwFLGCD5itgAfPlK2AH5itgARs0XwEL2KD5CtiB+fIVsAPzFbCADZqvgAVs0HwF7MB8+QrYoPkKWMAGzVfADsyXr4AdmK+ABWzQfAUsYIPmK2AH5stXwAbNV8ACNmi+AhYwX74CdmC+fAVs0HwFLGCD5itgB+bLV8AOzFfAAjZovgIWsEHzFbAD8+UrYIPmK2ABGzRfAQuYL9/4gAFMRMCAgAEIGICAAQEDEDAAAQMQMCBgAAIGIGBAwAAEDEDAAAQMCBiAgAEIGICAgZ/wAEc/bRBrmoFfAAAAAElFTkSuQmCC";
const profile = await mkdtemp(join(tmpdir(), "cover13-chrome-"));
const output = process.env.RUNNER_TEMP || "/tmp";
await mkdir(output, {recursive:true});
const app = spawn("pnpm", ["--filter","internal-dashboard","preview","--host","127.0.0.1","--port","4185"], {stdio:"ignore",detached:true});
const backend = spawn("pnpm", ["--filter","backend-api","exec","node","--import","tsx","tests/news-media-browser-fixture.ts"], {stdio:["ignore","inherit","inherit"],detached:true});
const chrome = spawn(process.env.CHROME_BIN || "/usr/bin/google-chrome-stable", [
  "--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9286",`--user-data-dir=${profile}`,"about:blank"
], {stdio:"ignore",detached:true});
let ws, seq=0, publicApp;
const pending = new Map(), dialogs = new Map(), exceptions = [], patchResponses = [], requests = [];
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
const state = async()=> (await request("/__media12")).body;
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
  await cdp("Fetch.enable",{patterns:[{urlPattern:"https://*"}]},sessionId);
  await cdp("Network.setBlockedURLs",{urls:["http://localhost:*"]},sessionId);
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
  await until(()=>evaluate(s,'location.href==="about:blank"'),"previous page unloaded");
  await cdp("Page.navigate",{url:base+path},s);
  await until(()=>evaluate(s,`location.pathname===${JSON.stringify(new URL(base+path).pathname)}`),"target page opened");
}
async function edit(s,id) { await navigate(s,`/dashboard/news/${id}/edit`); try { await until(()=>enabled(s,"Save As Draft"),"editor ready"); } catch (err) {console.log("Editor diagnostic",await evaluate(s,'({url:location.href,text:document.body.innerText.slice(0,2000)})'),requests,exceptions);await screenshot(s,"editor-diagnostic");throw err;} }
async function screenshot(s,name) {await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));}
async function dialogClick(s,text,accept) {
  dialogs.set(s,accept);
  // Runtime evaluation of a click opening native confirm waits until it is dismissed.
  await click(s,text);
}
try {
  await until(async()=>(await fetch(api+"/__media12")).ok,"synthetic API");
  await until(async()=>(await fetch(base+"/dashboard/")).ok,"Vite");
  await until(async()=>(await fetch("http://127.0.0.1:9286/json/version")).ok,"Chrome");
  const version=await(await fetch("http://127.0.0.1:9286/json/version")).json();
  console.log("Browser "+version.Browser);
  ws=new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
  ws.addEventListener("message",event=>{
    const msg=JSON.parse(event.data);
    if(msg.method==="Fetch.requestPaused"){
      const url=msg.params.request.url;
      if(url.startsWith("https://assets.fixture.invalid/")) void cdp("Fetch.fulfillRequest",{requestId:msg.params.requestId,responseCode:200,responseHeaders:[{name:"Content-Type",value:"image/png"}],body:PIXEL},msg.sessionId);
      else void cdp("Fetch.failRequest",{requestId:msg.params.requestId,errorReason:"BlockedByClient"},msg.sessionId);
    }
    if(msg.method==="Page.javascriptDialogOpening"){
      const accept=dialogs.get(msg.sessionId)??false;dialogs.delete(msg.sessionId);
      void cdp("Page.handleJavaScriptDialog",{accept},msg.sessionId);
    }
    if(msg.method==="Network.responseReceived" && msg.params.response.url.startsWith(api)) requests.push({session:msg.sessionId,status:msg.params.response.status,url:msg.params.response.url});
    if(msg.method==="Network.responseReceived" && /\/api\/v1\/admin\/news\/\d+$/.test(msg.params.response.url)) patchResponses.push({session:msg.sessionId,status:msg.params.response.status});
    if(msg.method==="Runtime.exceptionThrown") exceptions.push(msg.params.exceptionDetails?.exception?.description??msg.params.exceptionDetails?.text);
    const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);clearTimeout(p.timer);if(msg.error)p.reject(Error(msg.error.message));else p.resolve(msg.result);
  });
  // Exercise the real local public-site product feature state, while running
  // the same editorial upload flow against the same API. The persisted global
  // catalog switch is still planned under #62; the current local-only flag is
  // the only supported enabled-state fixture.
  {
    const show = false;
    const publicBase = "http://127.0.0.1:5173";
    await rm("apps/public-site/.next",{recursive:true,force:true});
    const env = {...process.env,NODE_ENV:"production",NEXT_PUBLIC_API_URL:api,API_UPSTREAM_URL:api,
      NEXT_PUBLIC_PUBLIC_URL:publicBase,NEXT_PUBLIC_DASHBOARD_URL:base,DASHBOARD_UPSTREAM_URL:base,
      NEXT_PUBLIC_GOOGLE_CLIENT_ID:"test-client-id.apps.googleusercontent.test",
      NEXT_PUBLIC_CAPTCHA_ENABLED:"false",NEXT_PUBLIC_CAPTCHA_SITE_KEY:"test-captcha-site-key",
      REVALIDATE_SECRET:"synthetic-cover-attribution-only-secret",NEXT_PUBLIC_TEST_SHOW_PRODUCTS:show?"1":"0"};
    const log=openSync(join(output,"public-build.log"),"w");
    const build=spawn("pnpm",["--filter","public-site","build"],{env,stdio:["ignore",log,log]});
    const result=await new Promise((resolve,reject)=>{build.on("error",reject);build.on("exit",resolve)});
    closeSync(log);
    assert.equal(result,0,"Next production build");
    publicApp=spawn("pnpm",["--filter","public-site","start"],{env,stdio:"ignore",detached:true});
    await until(async()=>(await fetch(publicBase)).ok,"Next public site",60000);
    const productResponse=await fetch(publicBase+"/products");
    check(productResponse.status===(show?200:404),"actual local public catalog "+(show?"enabled":"disabled")+" (HTTP "+productResponse.status+")");
  }
  const state0=await state(), credentials=state0.credentials;
  const auth=(await login(credentials[0])).join("; "), publisherAuth=(await login(credentials[2])).join("; ");
  const writer=await openSession(auth.split("; ")), publisher=await openSession(publisherAuth.split("; ")), reader=await openSession([]);
  const stories="/api/v1/admin/news", publicBase="http://127.0.0.1:5173";
  const altLabel="Cover image alt text",creditLabel="Cover image credit";
  const fieldValue=(s,label)=>evaluate(s,`document.querySelector('[aria-label='+JSON.stringify(${JSON.stringify(label)})+']')?.value`);
  const coverSrc=s=>evaluate(s,`document.querySelector('img[alt="News thumbnail"]')?.src`);
  const upload=async(s,name)=>{
    await evaluate(s,`(()=>{const bytes=Uint8Array.from(atob(${JSON.stringify(PIXEL)}),c=>c.charCodeAt(0));const f=new File([bytes],${JSON.stringify(name)},{type:"image/png"});const dt=new DataTransfer();dt.items.add(f);const input=document.querySelector("input[type=file]");if(!input||input.disabled)throw Error("cover upload unavailable");input.files=dt.files;input.dispatchEvent(new Event("change",{bubbles:true}));})()`);
  };
  async function readerSnapshot(slug,alt,credit) {
    const url=publicBase+"/news/"+slug;
    // Navigate from blank so Next's prior client cache cannot fake freshness.
    await cdp("Page.navigate",{url:"about:blank"},reader);
    await until(()=>evaluate(reader,'location.href==="about:blank"'),"reader previous document unloaded");
    await cdp("Page.navigate",{url},reader);
    await until(()=>evaluate(reader,`location.pathname===${JSON.stringify(new URL(url).pathname)}&&document.querySelector("article figure img")?.complete`),"public story rendered");
    const data=await evaluate(reader,`(()=>{const f=document.querySelector("article figure");return {alt:f?.querySelector("img")?.alt,credit:f?.querySelector("figcaption")?.textContent??null,og:document.querySelector('meta[property="og:image:alt"]')?.content,tw:document.querySelector('meta[name="twitter:image:alt"]')?.content}})()`);
    assert.deepEqual(data,{alt,credit:credit?"Credit: "+credit:null,og:alt,tw:alt});
    check(true,"reader exact alt, "+(credit?"visible credit":"no empty caption")+", Open Graph and Twitter description");
  }
  async function saved(id,version,expected={}) {
    await until(async()=>{const r=await request(stories+"/"+id,"GET",undefined,auth);return r.status===200&&r.body.data.revisionVersion===version&&Object.entries(expected).every(([k,v])=>r.body.data[k]===v)},`saved revision ${version}`);
    return (await request(stories+"/"+id,"GET",undefined,auth)).body.data;
  }
  const legacyId=state0.legacyId,legacySlug=state0.legacySlug;
  await readerSnapshot(legacySlug,"Legacy cover fixture",null);
  await edit(writer,legacyId);
  check(await fieldValue(writer,altLabel)===""&&await fieldValue(writer,creditLabel)===""&&await coverSrc(writer)==="https://assets.fixture.invalid/legacy.png","legacy story reopens with old cover and blank attribution");
  // Preserve old live metadata while updating a legacy story.
  await upload(writer,"legacy-replacement.png");
  await until(async()=> (await coverSrc(writer))?.includes("legacy-replacement-"),"legacy cover replacement finalized");
  check(await fieldValue(writer,altLabel)===""&&await fieldValue(writer,creditLabel)==="","replacement does not invent legacy attribution");
  await field(writer,altLabel,"Legacy replacement shows a city square");
  await field(writer,creditLabel,"Fixture Archive");
  await click(writer,"Save As Draft");
  await saved(legacyId,2,{thumbnailAltText:"Legacy replacement shows a city square",thumbnailCredit:"Fixture Archive"});
  await edit(writer,legacyId);
  check(await fieldValue(writer,creditLabel)==="Fixture Archive"&&await fieldValue(writer,altLabel)==="Legacy replacement shows a city square","legacy draft reopens exact new attribution");
  await readerSnapshot(legacySlug,"Legacy cover fixture",null);
  // New draft, already with image and meaningful metadata.
  const created=await request(stories,"POST",{title:"New attribution fixture",author:"Fixture reporter",categoryId:state0.categoryId,
    thumbnailUrl:"https://assets.fixture.invalid/first.png",thumbnailPublicId:"first",thumbnailAltText:"First cover image",thumbnailCredit:"Original photographer",
    content:encodeURIComponent("<p>Original article words retained</p>"),metaDescription:"Fixture summary"},auth);
  assert.equal(created.status,201,JSON.stringify(created.body));
  const id=created.body.data.id,slug=created.body.data.slug,path=stories+"/"+id;
  await edit(writer,id);
  check(await fieldValue(writer,altLabel)==="First cover image"&&await fieldValue(writer,creditLabel)==="Original photographer","new draft reopens exact metadata");
  await field(writer,creditLabel,"Unsaved credit");await field(writer,altLabel,"Unsaved description");
  await evaluate(writer,'document.querySelector(".ql-editor").focus()');
  await cdp("Input.insertText",{text:" Unsaved body text"},writer);
  await request("/__media12","POST",{corrupt:true});
  await upload(writer,"replacement.png");
  await until(()=>has(writer,"Only valid PNG and JPEG images are allowed."),"invalid replacement rejected");
  check(await fieldValue(writer,creditLabel)==="Unsaved credit"&&await fieldValue(writer,altLabel)==="Unsaved description"&&(await content(writer)).includes("Unsaved body text"),"failed replacement retains unsaved attribution and article text");
  await evaluate(writer,`document.querySelector('button[aria-label="Dismiss pending upload"]').click()`);
  await until(async()=>await coverSrc(writer)==="https://assets.fixture.invalid/first.png","dismiss restores saved image");
  check(true,"failed replacement retains old cover");
  await request("/__media12","POST",{corrupt:false});
  await upload(writer,"replacement.png");
  await until(async()=> (await coverSrc(writer))?.includes("replacement-"),"replacement finalized");
  check(await fieldValue(writer,altLabel)===""&&await fieldValue(writer,creditLabel)===""&&(await content(writer)).includes("Unsaved body text"),"only successful replacement clears stale alt and credit; body retained");
  await field(writer,creditLabel,"Fixture Photo B");
  await click(writer,"Save As Draft");
  const blank=await saved(id,2,{thumbnailCredit:"Fixture Photo B",thumbnailAltText:null});
  await edit(writer,id);
  check(await fieldValue(writer,altLabel)===""&&await fieldValue(writer,creditLabel)==="Fixture Photo B","private draft saves nullable alt and reopens credit");
  await click(writer,"Submit for review");
  await until(()=>has(writer,"Cover image alt text is required to publish."),"missing alt field error");
  check(await evaluate(writer,`document.querySelector('input[aria-label="Cover image alt text"]').getAttribute("aria-invalid")==="true"`),"missing alt blocks UI submission with linked error");
  assert.equal((await request(path+"/submit","POST",{newsId:id,version:2},auth)).status,400);
  check(true,"missing alt also blocked by direct API");
  await field(writer,altLabel,"Synthetic city square with geometric shapes");
  await click(writer,"Save As Draft");
  await saved(id,3,{thumbnailCredit:"Fixture Photo B",thumbnailAltText:"Synthetic city square with geometric shapes"});
  await edit(writer,id);
  await click(writer,"Preview saved revision");
  await until(()=>has(writer,"Credit: Fixture Photo B"),"private credit visible");
  check(await evaluate(writer,`document.querySelector('article[aria-label^="Private preview"] figure img').alt==="Synthetic city square with geometric shapes"`),"exact private preview shows saved cover alt and credit");
  await screenshot(writer,"private-attribution");
  await click(writer,"Return to editor");
  await click(writer,"Submit for review");
  await until(async()=> (await request(path,"GET",undefined,auth)).body.data.reviewState==="SUBMITTED","submitted exact revision");
  // Publisher compares exact revision through the dashboard; human approval
  // is recorded by the real interactive session (API call here is not a mock).
  await edit(publisher,id);
  await until(()=>has(publisher,"Submitted snapshot · revision 3"),"publisher snapshot");
  await evaluate(publisher,`[...document.querySelectorAll('section[aria-label="Saved revision snapshot"] summary')].find(el=>el.textContent==="View exact saved fields and content").click()`);
  await until(()=>has(publisher,"Fixture Photo B"),"expanded saved fields");
  check(await evaluate(publisher,`(()=>{const fields=[...document.querySelectorAll('section[aria-label="Saved revision snapshot"] dl > div')];return fields.some(x=>x.querySelector("dt")?.textContent==="Cover image credit"&&x.querySelector("dd")?.innerText==="Fixture Photo B")&&fields.some(x=>x.querySelector("dt")?.textContent==="Cover alt text"&&x.querySelector("dd")?.innerText==="Synthetic city square with geometric shapes")})()`),"publisher sees exact submitted attribution");
  assert.equal((await request(path+"/approve","POST",{newsId:id,version:3},publisherAuth)).status,200);
  await until(async()=> (await request("/api/v1/public/news/"+id)).status===200,"approved public API");
  await readerSnapshot(slug,"Synthetic city square with geometric shapes","Fixture Photo B");
  await screenshot(reader,"published-attribution");
  await edit(writer,id);
  await field(writer,creditLabel,"Private pending credit");
  await field(writer,altLabel,"Private pending alt");
  await click(writer,"Save As Draft");
  await saved(id,4,{thumbnailAltText:"Private pending alt",thumbnailCredit:"Private pending credit"});
  await readerSnapshot(slug,"Synthetic city square with geometric shapes","Fixture Photo B");
  await edit(writer,id);
  await field(writer,creditLabel,"");
  await field(writer,altLabel,"Revised approved description");
  await click(writer,"Save As Draft");
  await saved(id,5,{thumbnailAltText:"Revised approved description",thumbnailCredit:null});
  await edit(writer,id);
  check(await fieldValue(writer,creditLabel)===""&&await fieldValue(writer,altLabel)==="Revised approved description","explicit credit clearance persists on reopen");
  await click(writer,"Submit for review");
  await until(async()=> (await request(path,"GET",undefined,auth)).body.data.reviewState==="SUBMITTED","cleared credit submitted");
  assert.equal((await request(path+"/approve","POST",{newsId:id,version:5},publisherAuth)).status,200);
  await until(async()=> (await fetch(publicBase+"/news/"+slug).then(r=>r.text())).includes("Revised approved description"),"actual Next cache refreshed");
  await readerSnapshot(slug,"Revised approved description",null);
  check(!exceptions.length,"no uncaught browser runtime errors");
  console.log("All cover attribution browser checks passed.");
} finally {
  ws?.close();
  for(const child of [app,backend,chrome,publicApp]) if(child?.pid) try{process.kill(-child.pid,"SIGTERM");}catch{}
  await sleep(500);
  await rm(profile,{recursive:true,force:true});
}
