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
assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/issue79_[a-z0-9_]+$/);
const api="http://127.0.0.1:8185",cms="http://127.0.0.1:4185",site="http://127.0.0.1:5173";
const profile=await mkdtemp(join(tmpdir(),"issue79-browser-"));
const output=process.env.RUNNER_TEMP||"/tmp/issue79-evidence";
await mkdir(output,{recursive:true});
const children=[];
function run(cmd,args,env=process.env) {const p=spawn(cmd,args,{env,stdio:"ignore",detached:true});children.push(p);return p;}
run("pnpm",["--filter","backend-api","exec","node","--import","tsx","tests/news-author-ui-fixture.ts"]);
run("pnpm",["--filter","internal-dashboard","preview","--host","127.0.0.1","--port","4185"]);
run(process.env.CHROME_BIN||"/usr/bin/google-chrome-stable",["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9286",`--user-data-dir=${profile}`,"about:blank"]);
let ws,seq=0,checks=0,editorRef,readerRef;
const pending=new Map(),requests=[],responses=[],exceptions=[];
function check(value,label){assert.ok(value,label);checks++;console.log("PASS "+label);}
async function until(fn,label,max=30000){const end=Date.now()+max;while(Date.now()<end){try{if(await fn())return;}catch{}await sleep(100);}throw Error("Timeout "+label);}
function cdp(method,params={},sessionId){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timeout"));},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});}
async function evaluate(session,expression){const res=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},session);if(res.exceptionDetails)throw Error(res.exceptionDetails.exception?.description||res.exceptionDetails.text);return res.result.value;}
async function request(path,method="GET",data,cookie){const r=await fetch(api+path,{method,headers:{Origin:cms,...(data?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});return {status:r.status,body:await r.json(),cookies:r.headers.getSetCookie()};}
async function login(creds){const r=await request("/api/v1/auth/login","POST",creds);assert.equal(r.status,200,JSON.stringify(r.body));return r.cookies.map(c=>c.split(";")[0]);}
async function openSession(cookies,width=390,height=844){const {browserContextId}=await cdp("Target.createBrowserContext");const {targetId}=await cdp("Target.createTarget",{url:"about:blank",browserContextId});const {sessionId}=await cdp("Target.attachToTarget",{targetId,flatten:true});await cdp("Page.enable",{},sessionId);await cdp("Runtime.enable",{},sessionId);await cdp("Network.enable",{},sessionId);await cdp("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false},sessionId);await cdp("Network.setBlockedURLs",{urls:["https://*","http://localhost:*"]},sessionId);for(const c of cookies){const split=c.indexOf("=");await cdp("Network.setCookie",{name:c.slice(0,split),value:c.slice(split+1),url:cms,path:"/",httpOnly:c.startsWith("dx_session="),sameSite:"Lax"},sessionId);}return sessionId;}
const has=(s,v)=>evaluate(s,`Boolean(document.body?.innerText.includes(${JSON.stringify(v)}))`);
const button=t=>`[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===${JSON.stringify(t)})`;
const enabled=(s,t)=>evaluate(s,`(()=>{const b=${button(t)};return !!b&&!b.disabled})()`);
const click=(s,t,times=1)=>evaluate(s,`(()=>{const b=${button(t)};if(!b||b.disabled)throw Error("unavailable button");for(let i=0;i<${times};i++)b.click();})()`);
async function field(s,label,value){await evaluate(s,`(()=>{const e=document.querySelector('[aria-label='+JSON.stringify(${JSON.stringify(label)})+']');if(!e)throw Error("field missing");const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,"value").set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e instanceof HTMLSelectElement?"change":"input",{bubbles:true}));})()`);}
async function key(s,key,code){await cdp("Input.dispatchKeyEvent",{type:"keyDown",key,code:key,windowsVirtualKeyCode:code,...(key==="Enter"?{text:"\r",unmodifiedText:"\r"}:{})},s);await cdp("Input.dispatchKeyEvent",{type:"keyUp",key,code:key,windowsVirtualKeyCode:code},s);}
async function screen(s,name){await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));}
try {
  await until(async()=>(await fetch(api+"/__issue79")).ok,"API");
  await until(async()=>(await fetch(cms+"/dashboard/")).ok,"CMS");
  await until(async()=>(await fetch("http://127.0.0.1:9286/json/version")).ok,"Chrome");
  const ver=await(await fetch("http://127.0.0.1:9286/json/version")).json();ws=new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.addEventListener("open",res,{once:true});ws.addEventListener("error",rej,{once:true});});
  ws.addEventListener("message",event=>{const m=JSON.parse(event.data);if(m.method==="Runtime.exceptionThrown")exceptions.push(m.params.exceptionDetails?.text);const p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}});
  const f=(await request("/__issue79")).body;
  const cWriter=await login(f.credentials[0]),cEditor=await login(f.credentials[1]);
  const writer=cWriter.join("; "),pub=cEditor.join("; ");
  const authors="/api/v1/admin/news/authors",admin="/api/v1/admin/news",publicPath="/api/v1/public/news";
  const editor=await openSession(cEditor),reporter=await openSession(cWriter);editorRef=editor;readerRef=reporter;
  await cdp("Page.navigate",{url:cms+"/dashboard/"},editor);
  await until(()=>has(editor,"Public author identities"),"publisher manager");
  const display="Same name "+f.suffix,slugA="first-"+f.suffix,slugB="second-"+f.suffix;
  const setup=async(slug)=>{
    await field(editor,"Author display name",display);await field(editor,"Author slug",slug);
    await field(editor,"Author biography","Synthetic editorial bio");
    await evaluate(editor,`(()=>{const box=[...document.querySelectorAll("label")].find(l=>l.textContent.includes("Public identity available to story picker"))?.querySelector("input");if(!box)throw Error("status missing");if(!box.checked)box.click()})()`);
  };
  async function confirmStatus(){
    await until(()=>enabled(editor,"Confirm author status"),"visibility confirmation");
    await sleep(300);await click(editor,"Confirm author status");
  }
  await setup(slugA);await click(editor,"Create author identity");await confirmStatus();
  await until(()=>has(editor,"Author identity created."),"first profile");
  await click(editor,"New author identity");await setup(slugB);await click(editor,"Create author identity");await confirmStatus();
  await until(()=>has(editor,"Author identity created."),"second profile");
  const list=(await request(authors+"?q="+encodeURIComponent(display),"GET",undefined,pub)).body.data;
  const first=list.find(x=>x.slug===slugA),second=list.find(x=>x.slug===slugB);
  check(first&&second&&first.id!==second.id&&first.displayName===second.displayName,"equal names have distinct slugs and identities");
  await evaluate(editor,'document.querySelector("#author-profiles-title").scrollIntoView({block:"start"})');await screen(editor,"author-manager-mobile");
  await cdp("Page.navigate",{url:cms+"/dashboard/"},reporter);
  await until(()=>has(reporter,"Monitor newsroom workload"),"reporter overview");
  check(await evaluate(reporter,'!document.querySelector("#author-profiles-title")'),"reporter cannot manage identities");
  await cdp("Page.navigate",{url:cms+"/dashboard/news/create"},reporter);
  await until(()=>enabled(reporter,"Save As Draft"),"new draft");
  await field(reporter,"Title","Author picker draft "+f.suffix);
  await field(reporter,"Find an author",display);
  await click(reporter,"Search authors");
  await until(()=>evaluate(reporter,`[...document.querySelectorAll('select[aria-label="Select author profile"] option')].filter(x=>x.textContent.includes(${JSON.stringify(display)})).length===2`),"both author options");
  check(await evaluate(reporter,`[...document.querySelectorAll('select[aria-label="Select author profile"] option')].some(x=>x.textContent.includes(${JSON.stringify("/"+slugA)}))`),"picker distinguishes names by slug");
  await field(reporter,"Select author profile",second.id);
  await until(()=>evaluate(reporter,`document.querySelector('input[aria-label="Author"]')?.value===${JSON.stringify(display)}`),"byline snapshot");
  check(await evaluate(reporter,'document.querySelector(\'input[aria-label="Author"]\').disabled'),"linked byline cannot be spoofed through free-text field");
  await evaluate(reporter,'document.querySelector(\'[aria-label="Select author profile"]\').scrollIntoView({block:"center"})');await screen(reporter,"author-picker-mobile");
  await click(reporter,"Save As Draft");
  let saved;
  await until(async()=>{const r=await request(admin+"?q="+encodeURIComponent("Author picker draft "+f.suffix),"GET",undefined,writer);saved=r.body.data?.find(x=>x.title==="Author picker draft "+f.suffix);return saved?.authorProfile?.id===second.id;},"saved selected identity");
  check((await request(publicPath+"/"+saved.id)).status===404,"draft profile association stays private");
  await cdp("Page.navigate",{url:cms+"/dashboard/news/"+saved.id+"/edit"},reporter);
  await until(()=>enabled(reporter,"Use free-text byline"),"edit selected profile");
  await click(reporter,"Use free-text byline");
  await until(()=>evaluate(reporter,'!document.querySelector(\'input[aria-label="Author"]\').disabled'),"free text unblocked");
  await field(reporter,"Author","Independent byline");
  await click(reporter,"Save As Draft");
  await until(async()=>{const r=await request(admin+"/"+saved.id,"GET",undefined,writer);return r.body.data?.author==="Independent byline"&&r.body.data?.authorProfile===null;},"explicit clear preserved free text");
  check(true,"explicit unlink and free-text draft persisted");

  // Real publisher creates and approves a story associated with the first record.
  const article=await request(admin,"POST",{title:"Live author story "+f.suffix,authorProfileId:first.id,categoryId:f.categoryId,
    thumbnailUrl:"https://example.invalid/story.jpg",thumbnailAltText:"Synthetic cover",content:"<p>Live synthetic article</p>"},writer);
  assert.equal(article.status,201);const id=article.body.data.id;
  assert.equal((await request(admin+"/"+id+"/submit","POST",{newsId:id,version:1},writer)).status,200);
  assert.equal((await request(admin+"/"+id+"/approve","POST",{newsId:id,version:1},pub)).status,200);
  const before=(await request(publicPath+"/"+id)).body.data;check(before.publicAuthor.slug===slugA&&before.author===display,"live approved identity public");
  await cdp("Page.bringToFront",{},editor);
  await cdp("Page.reload",{},editor);await until(()=>has(editor,"Public author identities"),"manager reload");
  await field(editor,"Search author identities",slugA);await click(editor,"Search identities");
  await until(()=>enabled(editor,"Edit "+slugA),"find exact identity");
  await click(editor,"Edit "+slugA);
  await evaluate(editor,`(()=>{const box=[...document.querySelectorAll("label")].find(l=>l.textContent.includes("Public identity available to story picker"))?.querySelector("input");if(!box||!box.checked)throw Error("active flag missing");box.click()})()`);
  await click(editor,"Save author identity");await confirmStatus();
  await until(()=>has(editor,"Author identity updated."),"deactivation feedback");
  const after=(await request(publicPath+"/"+id)).body.data;
  check(after.author===display&&after.publicAuthor===undefined,"deactivation preserves published byline and hides profile");
  const visible=(await request(authors+"?q="+encodeURIComponent(display),"GET",undefined,writer)).body.data;
  check(visible.length===1&&visible[0].slug===slugB,"inactive profile absent from picker list");
  console.log(`ISSUE79_BROWSER_PASS ${checks} checks`);
} catch(error) {
  for (const [s,name] of [[editorRef,"author-editor-diagnostic"],[readerRef,"author-reporter-diagnostic"]]) if(s)try{
    console.log(name,await evaluate(s,"document.body.innerText.slice(0,3000)"));await screen(s,name);
  }catch{}
  console.error(error,{exceptions});throw error;
} finally { if(ws)ws.close();for(const p of children.reverse())try{process.kill(-p.pid,"SIGTERM");}catch{}await sleep(500);await rm(profile,{recursive:true,force:true});}
