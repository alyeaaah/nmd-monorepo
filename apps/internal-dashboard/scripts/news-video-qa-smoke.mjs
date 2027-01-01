// Actual built CMS and disposable loopback PostgreSQL DB; synthetic identities only.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

assert.equal(process.env.NODE_ENV,"test");
assert.equal(process.env.RBAC_TEST_DATABASE,"1");
const db=new URL(process.env.DATABASE_URL);
assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/issue95_[a-z0-9_]+$/);
const api="http://127.0.0.1:8185",cms="http://127.0.0.1:4185",site="http://127.0.0.1:5173";
const PIXEL="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/9sAAAAASUVORK5CYII=";
const profile=await mkdtemp(join(tmpdir(),"issue95-browser-"));
const output=process.env.RUNNER_TEMP||"/tmp/issue95-evidence";
await mkdir(output,{recursive:true});
const children=[];
function run(cmd,args,env=process.env) {const p=spawn(cmd,args,{env,stdio:cmd==="pnpm"?["ignore","inherit","inherit"]:"ignore",detached:true});children.push(p);return p;}
run("pnpm",["--filter","backend-api","exec","node","--import","tsx","tests/news-video-qa-fixture.ts"]);
run("pnpm",["--filter","internal-dashboard","preview","--host","127.0.0.1","--port","4185"]);
run("pnpm",["--filter","public-site","exec","next","start","-H","127.0.0.1","-p","5173"],{...process.env,NODE_ENV:"production"});
run(process.env.CHROME_BIN||"/usr/bin/google-chrome-stable",["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1","--remote-debugging-port=9286",`--user-data-dir=${profile}`,"about:blank"]);
let ws,seq=0,checks=0,editorRef,readerRef,providerRequests=0;
const pending=new Map(),requests=[],responses=[],exceptions=[];
function check(value,label){assert.ok(value,label);checks++;console.log("PASS "+label);}
async function until(fn,label,max=30000){const end=Date.now()+max;while(Date.now()<end){try{if(await fn())return;}catch{}await sleep(100);}throw Error("Timeout "+label);}
function cdp(method,params={},sessionId){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timeout"));},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});}
async function evaluate(session,expression){const res=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},session);if(res.exceptionDetails)throw Error(res.exceptionDetails.exception?.description||res.exceptionDetails.text);return res.result.value;}
async function request(path,method="GET",data,cookie){const r=await fetch(api+path,{method,headers:{Origin:cms,...(data?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});return {status:r.status,body:await r.json(),cookies:r.headers.getSetCookie(),cache:r.headers.get("cache-control")};}
async function login(creds){const r=await request("/api/v1/auth/login","POST",creds);assert.equal(r.status,200,JSON.stringify(r.body));return r.cookies.map(c=>c.split(";")[0]);}
async function openSession(cookies,width=390,height=844){const {browserContextId}=await cdp("Target.createBrowserContext");const {targetId}=await cdp("Target.createTarget",{url:"about:blank",browserContextId});const {sessionId}=await cdp("Target.attachToTarget",{targetId,flatten:true});await cdp("Page.enable",{},sessionId);await cdp("Runtime.enable",{},sessionId);await cdp("Network.enable",{},sessionId);await cdp("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false},sessionId);await cdp("Fetch.enable",{patterns:[{urlPattern:"https://*"}]},sessionId);await cdp("Network.setBlockedURLs",{urls:["http://localhost:*"]},sessionId);await cdp("Target.activateTarget",{targetId});for(const c of cookies){const split=c.indexOf("=");await cdp("Network.setCookie",{name:c.slice(0,split),value:c.slice(split+1),url:cms,path:"/",httpOnly:c.startsWith("dx_session="),sameSite:"Lax"},sessionId);}return sessionId;}
const has=(s,v)=>evaluate(s,`Boolean(document.body?.innerText.includes(${JSON.stringify(v)}))`);
const button=t=>`(()=>{const open=[...document.querySelectorAll(".ant-modal-wrap")].filter(el=>el.getBoundingClientRect().width>0&&getComputedStyle(el).display!=="none"&&getComputedStyle(el).visibility!=="hidden");const root=open.at(-1)||document;return [...root.querySelectorAll("button")].find(b=>b.textContent.trim()===${JSON.stringify(t)}&&b.getBoundingClientRect().width>0)})()`;
const enabled=(s,t)=>evaluate(s,`(()=>{const b=${button(t)};return !!b&&!b.disabled})()`);
const click=(s,t,times=1)=>evaluate(s,`(()=>{const b=${button(t)};if(!b||b.disabled)throw Error("unavailable button");for(let i=0;i<${times};i++)b.click();})()`);
async function field(s,label,value){await evaluate(s,`(()=>{const e=document.querySelector('[aria-label='+JSON.stringify(${JSON.stringify(label)})+']');if(!e)throw Error("field missing");const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,"value").set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e instanceof HTMLSelectElement?"change":"input",{bubbles:true}));})()`);}
async function key(s,key,code){await cdp("Input.dispatchKeyEvent",{type:"keyDown",key,code:key,windowsVirtualKeyCode:code,...(key==="Enter"?{text:"\r",unmodifiedText:"\r"}:{})},s);await cdp("Input.dispatchKeyEvent",{type:"keyUp",key,code:key,windowsVirtualKeyCode:code},s);}
async function screen(s,name){await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));}
try {
  await until(async()=>(await fetch(api+"/__issue95")).ok,"API");
  await until(async()=>(await fetch(cms+"/dashboard/")).ok,"CMS");
  await until(async()=>(await fetch("http://127.0.0.1:9286/json/version")).ok,"Chrome");
  const ver=await(await fetch("http://127.0.0.1:9286/json/version")).json();ws=new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.addEventListener("open",res,{once:true});ws.addEventListener("error",rej,{once:true});});
  ws.addEventListener("message",event=>{const m=JSON.parse(event.data);
    if(m.method==="Fetch.requestPaused"){const url=m.params.request.url;if(url.startsWith("https://www.youtube-nocookie.com/")){providerRequests++;if(url.includes("/Example5678")){void cdp("Fetch.fulfillRequest",{requestId:m.params.requestId,responseCode:404,responseHeaders:[{name:"Content-Type",value:"text/plain"}],body:Buffer.from("Synthetic missing video").toString("base64")},m.sessionId);return;}}if(url.startsWith("https://assets.fixture.invalid/"))void cdp("Fetch.fulfillRequest",{requestId:m.params.requestId,responseCode:200,responseHeaders:[{name:"Content-Type",value:"image/png"}],body:PIXEL},m.sessionId);else void cdp("Fetch.failRequest",{requestId:m.params.requestId,errorReason:"BlockedByClient"},m.sessionId);}
    if(m.method==="Page.javascriptDialogOpening"){void cdp("Page.handleJavaScriptDialog",{accept:false},m.sessionId);}
    if(m.method==="Runtime.exceptionThrown")exceptions.push(m.params.exceptionDetails?.text);const p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}});
  const f=(await request("/__issue95")).body;
  const writerCookies=await login(f.credentials[0]),editorCookies=await login(f.credentials[1]);
  const writer=writerCookies.join("; "),pub=editorCookies.join("; ");
  const admin="/api/v1/admin/news",publicPath="/api/v1/public/news",site="http://127.0.0.1:5173";
  const first=f.assets[0],second=f.assets[1],tag=f.suffix;
  const oldTranscript="Approved transcript "+tag,nextTranscript="Replacement transcript "+tag;
  const video={contractVersion:1,provider:"youtube",videoId:"Example1234",poster:{url:first.url,altText:"Verified first poster"},transcript:oldTranscript};
  const payload={title:"Video QA "+tag,author:"Synthetic reporter",categoryId:f.categoryId,thumbnailUrl:first.url,thumbnailPublicId:first.publicId,
    thumbnailAltText:video.poster.altText,content:"<p>Accessible article body "+tag+"</p>",video};
  const created=await request(admin,"POST",payload,writer);assert.equal(created.status,201,JSON.stringify(created.body));
  const id=created.body.data.id,slug=created.body.data.slug,path=admin+"/"+id,article="/news/"+slug;
  const staff=async()=>(await request(path,"GET",undefined,writer)).body.data;
  const live=async()=>request(publicPath+"/"+id);
  const ssr=async(url)=>{const r=await fetch(site+url,{redirect:"manual"});return {status:r.status,body:await r.text()}};
  const reporter=await openSession(writerCookies,390,844);readerRef=reporter;
  async function edit(session){await cdp("Page.navigate",{url:cms+"/dashboard/news/"+id+"/edit"},session);await until(()=>enabled(session,"Save As Draft"),"editor ready")}
  await until(async()=>(await fetch(site+"/")).ok,"Next public site");
  await edit(reporter);
  check((await live()).status===404&&(await ssr(article)).status===404,"unpublished video hidden from API and SSR");
  await click(reporter,"Preview saved revision");
  await until(()=>has(reporter,"Video preview")&&has(reporter,oldTranscript),"reporter saved preview");
  check(await has(reporter,"Not verified")&&await evaluate(reporter,`!document.querySelector('iframe[title="Saved video player"]')`),"missing captions visible to reporter, no automatic provider");
  await click(reporter,"Return to editor");await until(()=>enabled(reporter,"Submit for review"),"preview closed");
  await click(reporter,"Submit for review");await sleep(300);
  check((await staff()).reviewState==="DRAFT","missing caption blocks submit");
  check((await request(path+"/submit","POST",{newsId:id,version:1},writer)).status===400,"server rejects missing captions independently");
  // Close history transition fully: a fresh navigation avoids the outgoing animated form.
  await edit(reporter);await until(()=>evaluate(reporter,`document.querySelectorAll('[aria-label="Caption language"]').length===1`),"one current revision form");
  await field(reporter,"Caption language","id");
  const captionBox=`[...document.querySelectorAll("label")].find(x=>x.textContent.includes("I verified that captions")).querySelector("input")`;
  await until(()=>evaluate(reporter,`!(${captionBox}).disabled`),"caption checkbox enabled");
  await evaluate(reporter,`(${captionBox}).focus()`);
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:" ",code:"Space",windowsVirtualKeyCode:32},reporter);
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:" ",code:"Space",windowsVirtualKeyCode:32},reporter);
  await until(()=>evaluate(reporter,`(${captionBox}).checked`),"caption attested");console.log("STEP caption attested");
  await click(reporter,"Save As Draft");await until(async()=>{const d=await staff();return d.revisionVersion===2&&d.video?.captionTrack?.verified===true;},"valid caption draft saved");
  console.log("STEP valid caption saved");await edit(reporter);await until(()=>enabled(reporter,"Submit for review"),"reporter submit ready");await click(reporter,"Submit for review");await until(async()=>(await staff()).reviewState==="SUBMITTED","reporter submits");
  check((await request(path+"/approve","POST",{newsId:id,version:2},writer)).status===403,"reporter cannot self-approve");
  check((await request(path+"/revisions/2/preview")).status===401,"anonymous cannot read private preview");
  const editor=await openSession(editorCookies,1400,950);editorRef=editor;await edit(editor);
  await until(()=>enabled(editor,"Approve and publish"),"editor approval available");
  await click(editor,"Approve and publish");await until(()=>enabled(editor,"Approve and publish now"),"confirmation");
  await click(editor,"Approve and publish now");await until(async()=>(await live()).status===200,"approved video live");
  await until(async()=>{const r=await ssr(article);return r.status===200&&r.body.includes(oldTranscript);},"SSR revalidated after approval");
  check((await live()).cache?.includes("no-store")&&(await request(publicPath+"/slug/"+slug)).cache?.includes("no-store"),"approved slug and numeric detail forbid shared caching");
  check(true,"human CMS approval releases current video and transcript");
  const reader=await openSession([],390,844);await cdp("Page.navigate",{url:site+article},reader);
  await until(()=>has(reader,oldTranscript)&&enabled(reader,"Load video player (YouTube)"),"reader page");
  check(await evaluate(reader,`!document.querySelector('iframe[title="YouTube video player"]')`)&&providerRequests===0,"declined optional player: transcript readable, zero provider requests");
  check(await evaluate(reader,"document.documentElement.scrollWidth<=innerWidth+2"),"reader mobile no overflow");
  await evaluate(reader,`[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Load video player (YouTube)").focus()`);
  await key(reader,"Enter",13);await until(()=>evaluate(reader,`!!document.querySelector('iframe[title="YouTube video player"]')`),"keyboard player");
  await until(()=>providerRequests>0,"synthetic provider intercepted");
  check(await has(reader,oldTranscript),"blocked/missing provider leaves accessible transcript");
  await evaluate(reader,`document.querySelector("#article-video-transcript").scrollIntoView({block:"start"})`);await sleep(350);await screen(reader,"video-qa-reader");
  const replacement={...video,videoId:"Example5678",transcript:nextTranscript,poster:{url:second.url,altText:"Second poster"},captionTrack:{language:"id",verified:true}};
  const editResult=await request(path,"PATCH",{expectedRevisionVersion:2,thumbnailUrl:second.url,thumbnailPublicId:second.publicId,thumbnailAltText:"Second poster",video:replacement},writer);
  assert.equal(editResult.status,200,JSON.stringify(editResult.body));
  const apiOld=(await live()).body.data,htmlOld=await ssr(article);
  check(apiOld.video.videoId==="Example1234"&&htmlOld.body.includes(oldTranscript)&&!htmlOld.body.includes(nextTranscript)&&!htmlOld.body.includes("Example5678"),"private replacement hidden in approved API and previously warmed SSR");
  assert.equal((await request(path+"/submit","POST",{newsId:id,version:3},writer)).status,200);
  check((await request(path+"/approve","POST",{newsId:id,version:2},pub)).status===409,"stale approval rejected");
  assert.equal((await request(path+"/approve","POST",{newsId:id,version:3},pub)).status,200);
  await until(async()=>{const r=await ssr(article);return r.status===200&&r.body.includes(nextTranscript)&&!r.body.includes(oldTranscript);},"cache refresh replacement");
  check((await live()).body.data.video.videoId==="Example5678","approved correction replaces exact reader snapshot");
  await cdp("Page.reload",{},reader);await until(()=>has(reader,nextTranscript),"reader sees correction");
  check(await evaluate(reader,`!document.querySelector('iframe[title="YouTube video player"]')`),"new revision does not automatically reload prior consent/player");
  const priorRequests=providerRequests;await click(reader,"Load video player (YouTube)");await until(()=>providerRequests>priorRequests,"synthetic missing provider response");
  check(await has(reader,nextTranscript),"missing video response leaves corrected transcript readable");
  // Warm article cache, then explicitly simulate failed cache refresh with no secret.
  const warmSlug=await ssr(article),warmNumeric=await ssr("/news/"+id);assert.equal(warmSlug.status,200);assert.equal(warmNumeric.status,200);
  assert.equal((await request("/__issue95/cache-mode","POST",{mode:"off"})).status,200);
  check((await request(path+"/withdraw","POST",{newsId:id,expectedRevisionVersion:3,expectedLiveRevisionVersion:3},writer)).status===403,"reporter cannot withdraw live video");
  const withdrawn=await request(path+"/withdraw","POST",{newsId:id,expectedRevisionVersion:3,expectedLiveRevisionVersion:3},pub);
  assert.equal(withdrawn.status,200,JSON.stringify(withdrawn.body));
  check(withdrawn.body.publicCacheRefresh==="not_configured"&&(await live()).status===404,"withdrawal committed even without cache refresh");
  const absent=await ssr(article),numericAbsent=await ssr("/news/"+id);
  console.log("Withdrawal SSR statuses",{slug:absent.status,numeric:numericAbsent.status,containsVideo:absent.body.includes(nextTranscript)||absent.body.includes("Example5678")});
  check(absent.status===404&&!absent.body.includes(nextTranscript)&&!absent.body.includes("Example5678")&&!absent.body.includes("YouTube video player")&&numericAbsent.status===404,"withdrawal removes metadata and player even if cache refresh unavailable");
  // Restore only the synthetic cache setting; text/gallery regressions.
  assert.equal((await request("/__issue95/cache-mode","POST",{mode:"on"})).status,200);
  async function nonvideo(label,gallery){const r=await request(admin,"POST",{...payload,title:label+" "+tag,video:null,content:gallery?null:"<p>Text regression body.</p>",...(gallery?{gallery:[{assetId:first.id,url:first.url,altText:"Gallery image",caption:"Gallery caption",credit:"Fixture credit"}]}:{})},writer);
    assert.equal(r.status,201,JSON.stringify(r.body));const d=r.body.data,p=admin+"/"+d.id;
    assert.equal((await request(p+"/submit","POST",{newsId:d.id,version:1},writer)).status,200);
    assert.equal((await request(p+"/approve","POST",{newsId:d.id,version:1},pub)).status,200);
    return "/news/"+d.slug;
  }
  const textPath=await nonvideo("Text regression",false),galleryPath=await nonvideo("Gallery regression",true);
  await until(async()=>(await ssr(textPath)).body.includes("Text regression body"),"published text");
  await until(async()=>(await ssr(galleryPath)).body.includes("Gallery caption"),"published gallery");
  check(!(await ssr(textPath)).body.includes("YouTube video player")&&!(await ssr(galleryPath)).body.includes("YouTube video player"),"text and gallery remain accessible without video");
  console.log(`ISSUE95_BROWSER_PASS ${checks} checks`);
} catch(error) {
  for(const [s,name] of [[editorRef,"video-qa-editor-diagnostic"],[readerRef,"video-qa-reporter-diagnostic"]])if(s)try{console.log(name,await evaluate(s,"document.body.innerText.slice(0,4000)"));await screen(s,name);}catch{}
  console.error(error,{exceptions});throw error;
} finally { if(ws)ws.close();for(const p of children.reverse())try{process.kill(-p.pid,"SIGTERM");}catch{}await sleep(500);await rm(profile,{recursive:true,force:true});}
