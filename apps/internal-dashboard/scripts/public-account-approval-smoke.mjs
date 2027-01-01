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
const db=new URL(process.env.DATABASE_URL);assert.equal(db.hostname,"127.0.0.1");assert.match(db.pathname,/^\/public70_[a-z0-9_]+$/);
const profile=await mkdtemp(join(tmpdir(),"public70-")),output=process.env.RUNNER_TEMP??"/tmp";
await mkdir(output,{recursive:true});
const chrome=spawn(process.env.CHROME_BIN??"/usr/bin/google-chrome-stable",["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=9288",`--user-data-dir=${profile}`,"about:blank"],{stdio:"ignore",detached:true});
let ws,seq=0;const pending=new Map(),exceptions=[];
const check=(v,name)=>{assert.ok(v,name);console.log("PASS "+name)};
async function until(fn,name,ms=30000){const end=Date.now()+ms;while(Date.now()<end){try{if(await fn())return}catch{}await sleep(100)}throw Error("Timeout: "+name)}
function cdp(method,params={},sessionId){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timeout"))},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}))})}
async function evaluate(s,expression){const r=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},s);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
async function request(path,method="GET",body,token){const r=await fetch(api+path,{method,headers:{Origin:dashboard,...(body!==undefined?{"Content-Type":"application/json"}:{}),...(token?{Cookie:"dx_session="+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>null),sessionToken:r.headers.getSetCookie().find(c=>c.startsWith("dx_session="))?.split(";")[0].slice("dx_session=".length)}}
const info=async()=>(await request("/__public70")).body;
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
async function nav(s,url){await cdp("Page.navigate",{url:"about:blank"},s);await until(()=>evaluate(s,'location.href==="about:blank"'),"unloaded");await cdp("Page.navigate",{url},s);await until(()=>evaluate(s,`location.href===${JSON.stringify(url)}`),"route "+url);}
async function click(s,selector){await evaluate(s,`(()=>{const b=document.querySelector(${JSON.stringify(selector)});if(!b||b.disabled)throw Error("unavailable "+${JSON.stringify(selector)});b.click()})()`)}
async function clickText(s,t){await evaluate(s,`(()=>{const b=[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===${JSON.stringify(t)}&&!b.disabled);if(!b)throw Error("missing "+${JSON.stringify(t)});b.click()})()`)}
async function shot(s,name){await writeFile(join(output,name+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"},s)).data,"base64"));}
const page=dashboard+"/dashboard/public-accounts";
async function type(s,name,value){
  await cdp("Page.bringToFront",{},s);
  await evaluate(s,"document.querySelector("+JSON.stringify('input[name="'+name+'"]')+").focus()");
  await cdp("Input.insertText",{text:value},s);
  await until(async()=>await evaluate(s,"document.querySelector("+JSON.stringify('input[name="'+name+'"]')+").value.length")===value.length,"typed "+name,3000);
}
async function submit(s){await until(()=>evaluate(s,'!!document.querySelector("form button[type=submit]:not([disabled])")'),"auth form ready to submit"); await click(s,'form button[type="submit"]')}
async function login(s,email,password){
  await nav(s,site+"/auth/login");await until(()=>evaluate(s,'!!document.querySelector("[data-auth-ready=true]") && !!document.querySelector("input[name=email]")'),"login form");
  await type(s,"email",email);await type(s,"password",password);await submit(s);
}
try{
  await until(async()=>(await fetch(api+"/__public70")).ok,"fixture");
  await until(async()=>(await fetch(dashboard+"/dashboard/")).ok,"CMS");
  await until(async()=>(await fetch(site)).ok,"Next");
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
  const fixture=await info();
  const admin=await session(fixture.admin), editor=await session(fixture.editor), reader=await session(null,390), staff=await session(null);
  await nav(reader,site+"/auth/login?mode=register");
  await until(()=>evaluate(reader,'!!document.querySelector("[data-auth-ready=true]") && !!document.querySelector("input[name=name]")'),"create account form");
  const email="browser-approval70@example.invalid",password="SyntheticPublic123";
  await type(reader,"name","Browser Applicant");await type(reader,"email",email);await type(reader,"password",password);await submit(reader);
  try { await until(()=>has(reader,"Your public account will remain pending"),"registration state"); } catch(e){ await shot(reader,"registration-diagnostic"); console.log(await evaluate(reader,"document.body.innerText")); console.log("exceptions",exceptions); throw e; }check(await has(reader,"administrator approves it"),"public signup explains approval");
  const {token}=await(await fetch(api+"/__public70?email="+encodeURIComponent(email))).json();
  assert.ok(token);
  check((await request("/api/v1/auth/verify-email","POST",{token})).status===200,"verify real registration by synthetic email token");
  await login(reader,email,password);
  await until(()=>has(reader,"Account approval pending"),"pending account status");
  check(!await evaluate(reader,'!!document.querySelector("[aria-label=\\"Public account details\\"]")'),"pending reader has no private details");
  await shot(reader,"pending-mobile");
  await nav(admin,page);await until(()=>has(admin,"Browser Applicant"),"admin queue");
  check(await has(admin,"Email verified"),"verified account visible in admin queue");
  await nav(editor,page);await until(()=>has(editor,"Forbidden"),"non-admin route denied");
  check(!await has(editor,"Browser Applicant"),"non-admin cannot see applicants");
  await click(admin,'button[aria-label="Approve Browser Applicant"]');
  await until(()=>has(admin,"Approve Browser Applicant's public account?"),"approval confirmation");
  await clickText(admin,"Cancel");await until(()=>evaluate(admin,'!document.querySelector("[role=alertdialog]") || !document.querySelector("[role=alertdialog]").getBoundingClientRect().width'),"cancel dialog");
  check(await has(admin,"Browser Applicant"),"cancel keeps pending");
  await click(admin,'button[aria-label="Approve Browser Applicant"]');
  await until(()=>has(admin,"Approve Browser Applicant's public account?"),"open confirm");
  await clickText(admin,"Approve");await until(()=>has(admin,"Account approved."),"accepted approval");
  await clickText(admin,"Approved");await until(()=>has(admin,"Approved by"),"approved audit list and actor");
  check(await has(admin,"Approved by"),"review history actor recorded");await shot(admin,"approved-queue");
  await clickText(reader,"Check account status");await until(()=>has(reader,"Account approved"),"same session gets current approval");
  check(await has(reader,email),"approved reader sees own details");
  await until(()=>evaluate(reader,'[...document.querySelectorAll("header button")].some(b=>b.textContent.trim()==="Account")'),"navbar reflects current session");
  check(await evaluate(reader,'[...document.querySelectorAll("header button")].some(b=>b.textContent.trim()==="Account")'),"public navbar shows Account not CMS");await shot(reader,"approved-mobile");
  await nav(reader,site+"/news");await until(()=>has(reader,"News"),"news route");check(await has(reader,"News"),"public news unaffected");
  const staffProbe=await request("/api/v1/auth/login","POST",{email:fixture.staffEmail,password:"SyntheticStaff123"});
  check(staffProbe.status===200&&staffProbe.body.data.user.permissions.includes("news.view"),"staff credential and grants verified");
  await login(staff,fixture.staffEmail,"SyntheticStaff123");
  try { await until(()=>evaluate(staff,'location.href.includes("/dashboard")'),"staff login handoff"); } catch(e) { await shot(staff,"staff-login-diagnostic"); console.log(await evaluate(staff,"location.href"),await evaluate(staff,"document.body.innerText")); console.log("exceptions",exceptions); throw e; }
  check(await evaluate(staff,'location.href.includes("/dashboard")'),"staff password sign-in still reaches dashboard");
  const g=await request("/api/v1/auth/google-auth","POST",{idToken:"synthetic"});
  check(g.status===200&&g.body.data.user.publicAccountStatus==="PENDING","Google identity enters pending state");
  assert.ok(g.sessionToken);
  const googleReader=await session(g.sessionToken,390);
  await nav(googleReader,site+"/auth/login");await until(()=>has(googleReader,"Account approval pending"),"Google pending account view");
  check(await has(googleReader,"administrator must approve"),"Google pending state visible");
  await clickText(admin,"Pending");await until(()=>has(admin,"Google Browser Applicant"),"Google applicant appears in review queue");
  await click(admin,'button[aria-label="Reject Google Browser Applicant"]');await until(()=>has(admin,"Reject Google Browser Applicant's public account?"),"reject confirmation");
  await clickText(admin,"Reject");await until(()=>has(admin,"Account rejected."),"recorded rejection");
  await clickText(admin,"Rejected");await until(()=>has(admin,"Rejected by"),"rejection history and actor");
  check(await has(admin,"Rejected by"),"reviewer and date visible");
  await clickText(googleReader,"Check account status");
  await until(()=>has(googleReader,"Account not approved"),"rejected state in existing Google session");
  check(!await evaluate(googleReader,'!!document.querySelector("[aria-label=\\"Public account details\\"]")'),"rejected account cannot see approved details");
  await shot(googleReader,"rejected-mobile");
  check(exceptions.length===0,"no uncaught browser runtime exception");
  console.log("Public account approval browser smoke complete");
}finally{
  if(ws)ws.close();try{process.kill(-chrome.pid,"SIGTERM")}catch{}
  await sleep(300);await rm(profile,{recursive:true,force:true});
}
