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
assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/issue94_[a-z0-9_]+$/);
const api="http://127.0.0.1:8185",cms="http://127.0.0.1:4185",site="http://127.0.0.1:5173";
const PIXEL="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/9sAAAAASUVORK5CYII=";
const profile=await mkdtemp(join(tmpdir(),"issue94-browser-"));
const output=process.env.RUNNER_TEMP||"/tmp/issue94-evidence";
await mkdir(output,{recursive:true});
const children=[];
function run(cmd,args,env=process.env) {const p=spawn(cmd,args,{env,stdio:cmd==="pnpm"?["ignore","inherit","inherit"]:"ignore",detached:true});children.push(p);return p;}
run("pnpm",["--filter","backend-api","exec","node","--import","tsx","tests/news-video-ui-fixture.ts"]);
run("pnpm",["--filter","internal-dashboard","preview","--host","127.0.0.1","--port","4185"]);
run(process.env.CHROME_BIN||"/usr/bin/google-chrome-stable",["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1","--remote-debugging-port=9286",`--user-data-dir=${profile}`,"about:blank"]);
let ws,seq=0,checks=0,editorRef,readerRef;
const pending=new Map(),requests=[],responses=[],exceptions=[];
function check(value,label){assert.ok(value,label);checks++;console.log("PASS "+label);}
async function until(fn,label,max=30000){const end=Date.now()+max;while(Date.now()<end){try{if(await fn())return;}catch{}await sleep(100);}throw Error("Timeout "+label);}
function cdp(method,params={},sessionId){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timeout"));},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});}
async function evaluate(session,expression){const res=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},session);if(res.exceptionDetails)throw Error(res.exceptionDetails.exception?.description||res.exceptionDetails.text);return res.result.value;}
async function request(path,method="GET",data,cookie){const r=await fetch(api+path,{method,headers:{Origin:cms,...(data?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});return {status:r.status,body:await r.json(),cookies:r.headers.getSetCookie()};}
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
  await until(async()=>(await fetch(api+"/__issue94")).ok,"API");
  await until(async()=>(await fetch(cms+"/dashboard/")).ok,"CMS");
  await until(async()=>(await fetch("http://127.0.0.1:9286/json/version")).ok,"Chrome");
  const ver=await(await fetch("http://127.0.0.1:9286/json/version")).json();ws=new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.addEventListener("open",res,{once:true});ws.addEventListener("error",rej,{once:true});});
  ws.addEventListener("message",event=>{const m=JSON.parse(event.data);
    if(m.method==="Fetch.requestPaused"){const url=m.params.request.url;if(url.startsWith("https://assets.fixture.invalid/"))void cdp("Fetch.fulfillRequest",{requestId:m.params.requestId,responseCode:200,responseHeaders:[{name:"Content-Type",value:"image/png"}],body:PIXEL},m.sessionId);else void cdp("Fetch.failRequest",{requestId:m.params.requestId,errorReason:"BlockedByClient"},m.sessionId);}
    if(m.method==="Page.javascriptDialogOpening"){void cdp("Page.handleJavaScriptDialog",{accept:false},m.sessionId);}
    if(m.method==="Runtime.exceptionThrown")exceptions.push(m.params.exceptionDetails?.text);const p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}});
  const f=(await request("/__issue94")).body;
  const cWriter=await login(f.credentials[0]),cEditor=await login(f.credentials[1]);
  const writer=cWriter.join("; "),pub=cEditor.join("; ");
  const admin="/api/v1/admin/news",publicPath="/api/v1/public/news";
  const reporter=await openSession(cWriter,390,844);readerRef=reporter;
  const title="Video UI "+f.suffix,first=f.assets[0],second=f.assets[1];
  const draft=await request(admin,"POST",{title,author:"Synthetic reporter",categoryId:f.categoryId,
    thumbnailUrl:first.url,thumbnailPublicId:first.publicId,thumbnailAltText:"First poster",content:"<p>Article fallback.</p>",video:{contractVersion:1,provider:"youtube"}},writer);
  assert.equal(draft.status,201,JSON.stringify(draft.body));
  const story=draft.body.data.id,path=admin+"/"+story;
  const read=async()=>(await request(path,"GET",undefined,writer)).body.data;
  const edit=async(session)=>{await cdp("Page.navigate",{url:cms+"/dashboard/news/"+story+"/edit"},session);await until(()=>enabled(session,"Save As Draft"),"editor ready")};
  const input=(session,label)=>evaluate(session,`document.querySelector('[aria-label='+JSON.stringify(${JSON.stringify(label)})+']')?.value`);
  await edit(reporter);
  check(await input(reporter,"Video ID")===""&&await enabled(reporter,"Choose poster from media library"),"incomplete draft reopened");
  await field(reporter,"Video ID","https://unsafe.invalid/watch");
  await until(()=>has(reporter,"Use the 11-character YouTube video ID"),"invalid link");
  check(await evaluate(reporter,`document.querySelector('input[aria-label="Video ID"]').getAttribute("aria-invalid")==="true"`),"invalid link rejected inline");
  await click(reporter,"Save As Draft");await sleep(400);check((await read()).revisionVersion===1,"invalid identifier not saved");
  await field(reporter,"Video ID","Example1234");await field(reporter,"Caption language","id");
  await evaluate(reporter,'[...document.querySelectorAll("label")].find(x=>x.textContent.includes("I verified that captions")).querySelector("input").focus()');
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:" ",code:"Space",windowsVirtualKeyCode:32},reporter);
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:" ",code:"Space",windowsVirtualKeyCode:32},reporter);
  await field(reporter,"Video transcript","Transkrip video yang bisa dibaca.");
  await until(()=>evaluate(reporter,'[...document.querySelectorAll("label")].find(x=>x.textContent.includes("I verified that captions")).querySelector("input").checked'),"caption confirmation");
  check(true,"keyboard caption attestation");
  console.log("STEP open poster picker");await click(reporter,"Choose poster from media library");console.log("STEP waiting picker");await until(()=>enabled(reporter,"Search"),"poster picker");
  console.log("STEP search poster");await field(reporter,"Search media","video-bravo-"+f.suffix);await click(reporter,"Search");await until(()=>enabled(reporter,"Select image"),"poster found");
  console.log("STEP select poster");await click(reporter,"Select image");await until(()=>enabled(reporter,"Back to results"),"poster selected");
  await field(reporter,"Placement alt text","Canceled poster");
  const pickerClosed=()=>evaluate(reporter,'![...document.querySelectorAll(".ant-modal-wrap")].some(el=>el.getBoundingClientRect().width>0&&getComputedStyle(el).display!=="none")');
  await evaluate(reporter,`document.querySelector('.ant-modal input[aria-label="Placement alt text"]').focus()`);await key(reporter,"Escape",27);await until(pickerClosed,"picker closed after keyboard cancellation");await until(()=>has(reporter,"First poster"),"cancel retains first poster");
  check((await read()).thumbnailUrl===first.url,"cancel did not mutate existing poster");
  // Choose the second registered asset for the new revision.
  await click(reporter,"Choose poster from media library");await until(()=>enabled(reporter,"Search"),"second picker");
  await field(reporter,"Search media","video-bravo-"+f.suffix);await click(reporter,"Search");await until(()=>enabled(reporter,"Select image"),"second result");
  await click(reporter,"Select image");await until(()=>enabled(reporter,"Back to results"),"selected");await field(reporter,"Placement alt text","Second registered poster");
  await click(reporter,"Use image");await until(pickerClosed,"picker closed after selection");await until(()=>has(reporter,"Second registered poster"),"new cover selected");
  await evaluate(reporter,`document.querySelector('section[aria-label="Video story"]').scrollIntoView({block:"center"})`);await sleep(350);await screen(reporter,"video-form-mobile");
  check(await evaluate(reporter,"document.documentElement.scrollWidth<=innerWidth+2"),"mobile editor fits width");
  await click(reporter,"Save As Draft");
  await until(async()=>{const s=await read();return s.revisionVersion===2&&s.video?.poster?.url===second.url&&s.video?.captionTrack?.verified===true;},"saved complete video");
  check((await request(publicPath+"/"+story)).status===404,"draft still private");
  await edit(reporter);
  check(await input(reporter,"Video transcript")==="Transkrip video yang bisa dibaca.","transcript persists after reload");
  await field(reporter,"Video transcript","Unsaved private edit");
  await click(reporter,"Preview saved revision");
  await until(()=>has(reporter,"Video preview")&&has(reporter,"Transkrip video yang bisa dibaca."),"exact saved preview");
  check(await evaluate(reporter,`!document.querySelector('[aria-label="Saved video preview"]').innerText.includes("Unsaved private edit")`),"dirty form never changes saved preview");
  check(await evaluate(reporter,`!document.querySelector('iframe[title="Saved video player"]')`),"no external player before staff click");
  await click(reporter,"Load YouTube video preview");await until(()=>evaluate(reporter,`!!document.querySelector('iframe[title="Saved video player"]')`),"player created");
  check(await has(reporter,"Transkrip video yang bisa dibaca."),"blocked player retains transcript");
  await evaluate(reporter,`document.querySelector('[aria-label="Saved video preview"]').scrollIntoView({block:"center"})`);await sleep(350);await screen(reporter,"video-preview-blocked");
  await click(reporter,"Return to editor");await until(pickerClosed,"preview closed");await field(reporter,"Video transcript","Transkrip video yang bisa dibaca.");
  // Direct API uses the same frozen revision; the editor review UI must expose it.
  assert.equal((await request(path+"/submit","POST",{newsId:story,version:2},writer)).status,200);
  const editor=await openSession(cEditor,1400,950);editorRef=editor;await edit(editor);await until(()=>has(editor,"Submitted snapshot"),"review exact snapshot");
  await evaluate(editor,`[...document.querySelectorAll("summary")].find(x=>x.textContent.includes("View exact saved fields and content")).click()`);
  await until(()=>has(editor,"Video metadata, captions and transcript"),"review expanded metadata");
  check(await has(editor,"Video metadata, captions and transcript")&&await has(editor,"Transkrip video yang bisa dibaca."),"video appears in review comparison");
  const returned=await request(path+"/return","POST",{newsId:story,version:2,reason:"Clarify transcript"},pub);
  assert.equal(returned.status,200,JSON.stringify(returned.body));await edit(reporter);await until(()=>has(reporter,"Clarify transcript"),"review returned");
  await field(reporter,"Video transcript","Corrected transcript.");await click(reporter,"Save As Draft");await until(async()=>(await read()).revisionVersion===3,"correction saved");
  assert.equal((await request(path+"/submit","POST",{newsId:story,version:3},writer)).status,200);
  assert.equal((await request(path+"/approve","POST",{newsId:story,version:3},pub)).status,200);
  check((await request(publicPath+"/"+story)).body.data.video.transcript==="Corrected transcript.","returned correction approved exact revision");
  await edit(reporter);await click(reporter,"Remove video from draft");await until(()=>enabled(reporter,"Remove video"),"confirm removal");
  await click(reporter,"Cancel");await until(pickerClosed,"removal confirm closed");await until(()=>enabled(reporter,"Remove video from draft"),"cancel removal");
  check(await input(reporter,"Video ID")==="Example1234","cancel removal preserves video");
  await click(reporter,"Remove video from draft");await until(()=>enabled(reporter,"Remove video"),"confirm second removal");await click(reporter,"Remove video");
  await until(()=>enabled(reporter,"Add video story"),"video cleared locally");await click(reporter,"Save As Draft");await until(async()=>(await read()).revisionVersion===4&&!(await read()).video,"removed draft saved");
  const current=(await request(publicPath+"/"+story)).body.data;
  check(current.video.videoId==="Example1234"&&(await read()).thumbnailUrl===second.url,"removal retains live video and shared image");
  console.log(`ISSUE94_BROWSER_PASS ${checks} checks`);
} catch(error) {
  for(const [s,name] of [[editorRef,"video-editor-diagnostic"],[readerRef,"video-reporter-diagnostic"]])if(s)try{console.log(name,await evaluate(s,"document.body.innerText.slice(0,4000)"));await screen(s,name);}catch{}
  console.error(error,{exceptions});throw error;
} finally { if(ws)ws.close();for(const p of children.reverse())try{process.kill(-p.pid,"SIGTERM");}catch{}await sleep(500);await rm(profile,{recursive:true,force:true});}
