import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const chromePath = process.env.CHROME_BIN || "/usr/bin/google-chrome-stable";
const diagnosticDev = process.argv.includes("--diagnostic-dev");
const baseUrl = diagnosticDev ? "http://127.0.0.1:5175" : "http://127.0.0.1:5173";
const apiOrigin = "http://127.0.0.1:8081";
const fixtureRevalidateSecret = "local-only-synthetic-revalidation-secret";
const cdpPort = diagnosticDev ? 9223 : 9222;
const outputDir = process.env.RUNNER_TEMP ?? "/tmp";
const localOrigins = new Set([new URL(baseUrl).origin, apiOrigin]);
let app;
let chrome;
let socket;
let sequence = 0;
const pending = new Map();
const networkDiagnostics = [];
const pageExceptions = [];
const requestsById = new Map();

function boundedPush(items, value, limit = 100) {
  items.push(value);
  if (items.length > limit) items.shift();
}

function localRequestPath(value) {
  try {
    const url = new URL(value);
    return localOrigins.has(url.origin) ? url.pathname : null;
  } catch {
    return null;
  }
}

function sanitizedMessage(value, limit = 300) {
  return String(value ?? "")
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[url]")
    .replace(/\b(authorization|cookie|token|secret|api[_-]?key)\b\s*[:=]\s*[^\s,;]+/gi, "$1=[redacted]")
    .slice(0, limit);
}

function callFrames(stackTrace) {
  return (stackTrace?.callFrames ?? []).slice(0, 5).map((frame) => ({
    functionName: sanitizedMessage(frame.functionName, 80),
    path: localRequestPath(frame.url) ?? "[non-local script]",
    line: frame.lineNumber ?? null,
  }));
}

function recordCdpEvent(message) {
  if (message.method === "Network.requestWillBeSent") {
    const path = localRequestPath(message.params.request.url);
    if (path) {
      requestsById.set(message.params.requestId, path);
      boundedPush(networkDiagnostics, { event: "request", method: message.params.request.method, path });
    }
  } else if (message.method === "Network.responseReceived") {
    const path = localRequestPath(message.params.response.url);
    if (path) {
      requestsById.set(message.params.requestId, path);
      boundedPush(networkDiagnostics, { event: "response", path, status: message.params.response.status, resourceType: message.params.type });
    }
  } else if (message.method === "Network.loadingFailed") {
    const path = requestsById.get(message.params.requestId);
    if (path) boundedPush(networkDiagnostics, { event: "failed", path, error: sanitizedMessage(message.params.errorText), blockedReason: message.params.blockedReason ?? null });
    requestsById.delete(message.params.requestId);
  } else if (message.method === "Network.loadingFinished") {
    requestsById.delete(message.params.requestId);
  } else if (message.method === "Runtime.exceptionThrown") {
    const details = message.params.exceptionDetails ?? {};
    boundedPush(pageExceptions, {
      source: "runtime",
      message: sanitizedMessage(details.exception?.description ?? details.text, 900),
      url: localRequestPath(details.url) ?? "[non-local script]",
      line: details.lineNumber ?? null,
      frames: callFrames(details.stackTrace),
    }, 30);
  } else if (message.method === "Runtime.consoleAPICalled" && (diagnosticDev ? ["error", "assert", "warning", "warn"] : ["error", "assert"]).includes(message.params.type)) {
    boundedPush(pageExceptions, {
      source: "console-api",
      message: (message.params.args ?? []).slice(0, 4).map((arg) =>
        sanitizedMessage(arg.description ?? arg.value ?? arg.preview?.description ?? arg.type, diagnosticDev ? 1800 : 700)).join(" | ").slice(0, diagnosticDev ? 3500 : 1200),
      frames: callFrames(message.params.stackTrace),
    }, 30);
  } else if (message.method === "Log.entryAdded" && message.params.entry?.level === "error") {
    const entry = message.params.entry;
    boundedPush(pageExceptions, {
      source: "console",
      message: sanitizedMessage(entry.text),
      url: localRequestPath(entry.url) ?? "[non-local script]",
      line: entry.lineNumber ?? null,
    }, 30);
  }
}

function check(condition, message) {
  assert.ok(condition, message);
  console.log(`PASS ${message}`);
}

async function waitFor(predicate, message, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await predicate()) return;
    } catch {}
    await delay(250);
  }
  throw new Error(`Timed out waiting for ${message}`);
}

async function cdp(method, params = {}) {
  const id = ++sequence;
  const result = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP timeout for ${method}`));
    }, 15000);
    pending.set(id, { resolve, reject, timer });
  });
  socket.send(JSON.stringify({ id, method, params }));
  return result;
}

async function evaluate(expression) {
  const response = await cdp("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  if (response.exceptionDetails) {
    throw new Error(response.exceptionDetails.text ?? "Browser evaluation failed");
  }
  return response.result?.value;
}

async function key(key, keyCode) {
  await cdp("Input.dispatchKeyEvent", {
    type: "keyDown",
    key,
    code: key,
    windowsVirtualKeyCode: keyCode,
  });
  await cdp("Input.dispatchKeyEvent", {
    type: "keyUp",
    key,
    code: key,
    windowsVirtualKeyCode: keyCode,
  });
}

async function setViewport(width, height) {
  await cdp("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width <= 720,
  });
}

async function navigate(path) {
  console.log(`Navigating to ${path}`);
  await cdp("Page.navigate", { url: `${baseUrl}${path}` });
  await waitFor(async () => (await evaluate("document.readyState")) === "complete", `page ${path}`);
  await waitFor(async () => await evaluate('Boolean(document.querySelector(\'header nav[aria-label="Primary navigation"]\'))'), "primary navigation");
  await delay(250);
}

async function screenshot(name) {
  const result = await cdp("Page.captureScreenshot", { format: "png", fromSurface: true });
  const fs = await import("node:fs/promises");
  await fs.writeFile(`${outputDir}/${name}.png`, Buffer.from(result.data, "base64"));
}

// Run against the disposable database populated by news-numeric-slug.integration.test.ts.
async function readerAxSnapshot(name) {
  await cdp("Accessibility.enable");
  const {nodes}=await cdp("Accessibility.getFullAXTree");
  const selected=nodes.filter(n=>!n.ignored&&["main","contentinfo","navigation","heading","link","button","searchbox","textbox","combobox","alert","status","image"].includes(n.role?.value))
    .map(n=>({role:n.role.value,name:n.name?.value??"",description:n.description?.value??"",properties:(n.properties??[]).filter(p=>["level","focused","invalid","live","expanded","readonly","current","required"].includes(p.name)).map(p=>({name:p.name,value:p.value?.value}))}));
  const fs=await import("node:fs/promises");
  await fs.writeFile(outputDir+"/issue-46-ax-"+name+".json",JSON.stringify(selected,null,2));
  return selected;
}
async function diagnoseReaderA11yBefore() {
  await cdp("Network.setBlockedURLs",{urls:["https://*"]});
  console.log("BROWSER_VERSION",JSON.stringify(await cdp("Browser.getVersion")));
  await setViewport(1440,900);
  await navigate("/news?q=accessibility%20card");
  await waitFor(()=>evaluate(`document.querySelector("#news-search-results article h3")?.textContent.includes("Synthetic accessibility card")`),"baseline fixture");
  const before=await readerAxSnapshot("before");
  console.log("BASELINE",JSON.stringify(await evaluate(`({skip:!!document.querySelector('a[href="#main-content"]'),headings:[...document.querySelectorAll('main h1,main h2,main h3')].map(x=>[x.tagName,x.innerText]),card:[...document.querySelectorAll('#news-search-results article a')].map(x=>[x.innerText,x.getAttribute('aria-label')]),alt:document.querySelector('#news-search-results article img')?.alt,categoryNav:!!document.querySelector('nav[aria-label="Rubrik berita"]')})`)));
  console.log("BASELINE_AX_CARD",JSON.stringify(before.filter(n=>n.role==="link"&&n.name==="Read More")));
  await evaluate(`document.querySelector("#news-search-results").scrollIntoView({block:"center"})`);
  await delay(1000);
  await screenshot("issue-46-before-card");
  await cdp("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await setViewport(320,800);
  await navigate("/news?q=accessibility%20card");
  console.log("BASELINE_REDUCED_MOTION",JSON.stringify(await evaluate(`({scrollBehavior:getComputedStyle(document.documentElement).scrollBehavior,width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth})`)));
  await screenshot("issue-46-before-mobile");
  const outage=await fetch(baseUrl+"/news?q=synthetic%20reader%20outage");
  console.log("BASELINE_ARCHIVE_OUTAGE",outage.status,(await outage.text()).includes("Berita sementara tidak tersedia"));
}

async function verifyReaderA11y() {
  const version=await cdp("Browser.getVersion");
  console.log("BROWSER_VERSION",JSON.stringify(version));
  const initialCount=await (await fetch(apiOrigin+"/__smoke-contact-count")).json();
  await cdp("Network.setBlockedURLs",{urls:["https://*"]});
  await cdp("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  const pressEnter=async()=>{
    await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Enter",code:"Enter",windowsVirtualKeyCode:13,text:"\r",unmodifiedText:"\r"});
    await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Enter",code:"Enter",windowsVirtualKeyCode:13});
  };
  const tabTo=async(selector,label,max=85)=>{
    const matches=()=>evaluate(`document.activeElement?.matches(${JSON.stringify(selector)})`);
    for(let i=0;i<max&&!await matches();i++) await key("Tab",9);
    assert.ok(await matches(),"Tab could not reach "+label);
    const style=await evaluate(`(() => {const el=document.activeElement,c=getComputedStyle(el),r=el.getBoundingClientRect();return {focus:el.matches(":focus-visible"),outline:c.outlineStyle,outlineWidth:parseFloat(c.outlineWidth),shadow:c.boxShadow,rect:r.width>0&&r.height>0}})()`);
    check(style.focus&&style.rect&&((style.outline!=="none"&&style.outlineWidth>0)||style.shadow!=="none"),"visible keyboard focus: "+label);
  };
  const type=async(value)=>cdp("Input.insertText",{text:value});
  const replace=async(value)=>{
    await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"a",code:"KeyA",windowsVirtualKeyCode:65,modifiers:2});
    await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"a",code:"KeyA",windowsVirtualKeyCode:65,modifiers:2});
    await type(value);
  };
  const waitPath=async(path)=>waitFor(async()=>await evaluate(`location.pathname===${JSON.stringify(path)}`),"keyboard path "+path);
  const hasAx=(nodes,role,name)=>nodes.some(n=>n.role===role&&n.name.includes(name));
  const target="/news/synthetic-accessibility-card";
  const cardSelector='a[href="'+target+'"]';
  for(const [width,height,mode] of [[1440,900,"desktop"],[390,844,"mobile"]]){
    await setViewport(width,height);
    await navigate("/");
    // First Tab from the freshly loaded document must be the skip link.
    await key("Tab",9);
    check(await evaluate(`document.activeElement?.getAttribute("href")==="#main-content" && document.activeElement.matches(":focus-visible")`),mode+" first Tab exposes skip link");
    await screenshot("issue-46-skip-"+mode);
    await pressEnter();
    await waitFor(async()=>await evaluate(`document.activeElement?.id==="main-content"`),mode+" skip moves to main");
    check(await evaluate(`document.activeElement.tagName==="MAIN"`),mode+" skip targets the main landmark");
    // Start a fresh keyboard-only journey from the homepage, not a programmatic focus.
    await navigate("/");
    if(mode==="mobile"){
      await tabTo('button[aria-controls="mobile-primary-navigation"]',"mobile menu");
      await pressEnter();
      await waitFor(async()=>await evaluate(`document.querySelector('button[aria-controls="mobile-primary-navigation"]').getAttribute("aria-expanded")==="true"`),"menu open");
      await tabTo('#mobile-primary-navigation a',"first mobile menu link");
      await screenshot("issue-46-mobile-menu-keyboard");
      await key("Escape",27);
      check(await evaluate(`document.activeElement?.getAttribute("aria-controls")==="mobile-primary-navigation" && document.activeElement.getAttribute("aria-expanded")==="false"`),"Escape closes menu and returns focus");
      await pressEnter();
      await tabTo('#mobile-primary-navigation a[href="/news"]',"mobile news navigation");
    }else await tabTo('header a[aria-label="Cari berita"]',"desktop news navigation");
    await pressEnter();await waitPath("/news");
    await waitFor(async()=>await evaluate(`!!document.querySelector('input[type="search"][name=q]')`),"archive loaded");
    await tabTo('input[type="search"][name=q]',mode+" search box");
    await type("accessibility card");
    await waitFor(async()=>await evaluate(`new URL(location.href).searchParams.get("q")==="accessibility card" && document.querySelector('#news-search-results a[href="${target}"]')!==null`),mode+" debounced search");
    await tabTo('nav[aria-label="Rubrik berita"] a[href*="categoryId=9201"]',mode+" section filter");
    await pressEnter();
    await waitFor(async()=>await evaluate(`new URL(location.href).searchParams.get("categoryId")==="9201" && new URL(location.href).searchParams.get("q")==="accessibility card" && document.querySelector('nav[aria-label="Rubrik berita"] a[aria-current="true"]')?.getAttribute("href")?.includes("categoryId=9201")`),mode+" filtered search");
    let tree=await readerAxSnapshot("archive-"+mode);
    check(hasAx(tree,"navigation","Rubrik berita")&&hasAx(tree,"searchbox","Cari berita dan wawasan")&&hasAx(tree,"heading","Berita terbit")&&hasAx(tree,"link","Baca: Synthetic accessibility card")&&hasAx(tree,"image","Synthetic cover showing a news illustration")&&tree.some(n=>n.role==="status"),mode+" AX tree has named controls, result heading, status and approved alt");
    await tabTo('#news-search-results '+cardSelector,mode+" article card");
    await screenshot("issue-46-after-card-"+mode);
    await pressEnter();await waitPath(target);
    await waitFor(async()=>await evaluate(`document.querySelector("#article-headline")?.innerText==="Synthetic accessibility card"`),"article headline");
    await tabTo('article a[href="/section/synthetic-section"]',mode+" permanent section link");
    await pressEnter();await waitPath("/section/synthetic-section");
    await tabTo('#section-stories '+cardSelector,mode+" section article link");
    await pressEnter();await waitPath(target);
    await waitFor(async()=>await evaluate(`document.querySelector("#article-headline")?.innerText==="Synthetic accessibility card"`),"section article");
    await evaluate(`Object.defineProperty(navigator,"share",{configurable:true,value:undefined});Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async()=>{throw new Error("Synthetic denied")}}})`);
    await tabTo('article button[aria-label="Bagikan artikel"]',mode+" share");
    await pressEnter();
    await waitFor(async()=>await evaluate(`document.querySelector('article [role="status"]').innerText.includes("Salin tautan secara manual")`),"share fallback");
    await tabTo('article input[readonly]',mode+" selectable canonical URL");
    check(await evaluate(`document.activeElement.selectionStart===0 && document.activeElement.selectionEnd===document.activeElement.value.length && document.activeElement.value===${JSON.stringify(baseUrl+target)}`),mode+" canonical link fallback is keyboard-selectable");
    tree=await readerAxSnapshot("article-"+mode);
    check(hasAx(tree,"heading","Synthetic accessibility card")&&hasAx(tree,"button","Bagikan artikel")&&hasAx(tree,"textbox","URL artikel")&&tree.some(n=>n.role==="status"),mode+" AX article heading, share, live fallback and labelled input");
    check(await evaluate(`document.querySelector('article figure img')?.alt==="Synthetic cover showing a news illustration" && document.querySelectorAll('article h1').length===1`),mode+" meaningful article cover alt and one headline");
    await screenshot("issue-46-share-"+mode);
    await tabTo('article a[href^="/contact?topic=correction"]',mode+" correction link");
    await pressEnter();await waitPath("/contact");
    await waitFor(async()=>await evaluate(`document.querySelector('[name=articleUrl]')?.value===${JSON.stringify(baseUrl+target)}`),"contact prefill");
    await tabTo('#contact-form button[type="submit"]',mode+" submit empty form");
    await pressEnter();
    await waitFor(async()=>await evaluate(`!!document.querySelector("#contact-fullName-error")&&document.activeElement?.name==="fullName"`),"invalid submit moves focus");
    check(await evaluate(`document.activeElement.getAttribute("aria-invalid")==="true" && document.activeElement.getAttribute("aria-describedby")==="contact-fullName-error"&&document.querySelector("#contact-fullName-error").getAttribute("role")==="alert"`),mode+" validation error linked and announced; focus moved");
    tree=await readerAxSnapshot("error-"+mode);
    check(tree.some(n=>n.role==="textbox"&&n.name.includes("Full name")&&n.properties.some(p=>p.name==="invalid"&&p.value==="true"))&&tree.some(n=>n.role==="alert"),mode+" invalid field and alert exist in AX tree");
    await screenshot("issue-46-error-"+mode);
    await type("Synthetic Reader");
    await tabTo('[name=email]',mode+" email input");
    await type("reader@example.test");
    await tabTo('[name=message]',mode+" message input");
    await type("server error");
    await tabTo('#contact-form button[type="submit"]',mode+" submit correction");
    await pressEnter();
    await waitFor(async()=>await evaluate(`document.querySelector('#contact-form [role=status]').innerText.includes("could not send")`),"failed contact");
    check(await evaluate(`!document.querySelector('#contact-form button[type="submit"]').disabled`),mode+" failed feedback recovers and is announced");
    // Reverse tab to message, replace text with a keyboard-only retry.
    await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Tab",code:"Tab",windowsVirtualKeyCode:9,modifiers:8});
    await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Tab",code:"Tab",windowsVirtualKeyCode:9,modifiers:8});
    check(await evaluate(`document.activeElement?.name==="message"`),mode+" Shift+Tab returns to message field");
    await replace("A synthetic correction");
    await tabTo('#contact-form button[type="submit"]',mode+" submit retry");
    await pressEnter();
    await waitFor(async()=>await evaluate(`document.querySelector('#contact-form [role=status]').innerText.includes("message has been received")`),"successful feedback");
    check(await evaluate(`document.querySelector('[name=fullName]').value==="" && document.querySelector('[name=message]').value===""`),mode+" successful retry announces receipt and resets fields");
    await screenshot("issue-46-success-"+mode);
  }
  const afterCount=await (await fetch(apiOrigin+"/__smoke-contact-count")).json();
  check(afterCount.count===initialCount.count+4,"both invalid submissions stay local; only two failed and two successful requests made");
  await setViewport(320,800);
  await navigate("/news?q=accessibility%20card");
  check(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth && getComputedStyle(document.documentElement).scrollBehavior==="auto" && [...document.querySelectorAll("main section,main article")].every(el=>getComputedStyle(el).animationName==="none")`),"320px archive fits and reduced-motion reveal/scroll disabled");
  await screenshot("issue-46-after-mobile");
  for(const width of [720,360,320]){
    await setViewport(width,800);
    for(const path of ["/news?q=accessibility%20card","/section/synthetic-section",target,"/contact?topic=correction"]){
      await navigate(path);
      check(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`),width+"px reflow without page overflow: "+path);
    }
  }
  await setViewport(1440,900);
  await navigate("/news?q=synthetic%20reader%20outage");
  check(await evaluate(`document.querySelector('main [role=alert]')?.innerText.includes("Berita sementara tidak tersedia")&&!!document.querySelector('main [role=alert] a')`),"archive outage exposes actionable alert instead of generic 500");
  await readerAxSnapshot("outage");
  await tabTo('main [role=alert] a',"archive retry link");
  await screenshot("issue-46-outage");
  // Browser-shell zoom is unavailable in headless CDP; CSS viewport reflow
  // above covers effective 200% and 400% width without claiming real zoom.
  await setViewport(1440,900);
  await navigate(target);
  const before=await evaluate(`({width:innerWidth,dpr:devicePixelRatio})`);
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"+",code:"Equal",windowsVirtualKeyCode:187,modifiers:2});
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"+",code:"Equal",windowsVirtualKeyCode:187,modifiers:2});
  const after=await evaluate(`({width:innerWidth,dpr:devicePixelRatio})`);
  console.log("HEADLESS_BROWSER_ZOOM",JSON.stringify({before,after,actualChange:before.width!==after.width||before.dpr!==after.dpr}));
}

async function verifyNumericSlugBrowser() {
  const read=async(path)=>{const r=await fetch(apiOrigin+path);assert.equal(r.status,200);return (await r.json()).data;};
  const api="/api/v1/public/news";
  const a=await read(api+"/slug/article-2026"), b=await read(api+"/slug/article-2026-2"), legacy=await read(api+"/2026");
  check(a.title==="2026"&&b.title==="2026"&&a.id!==b.id&&legacy.id==="2026"&&legacy.title==="Independent ID 2026","actual API separates the two numeric titles and independent historic ID");
  check((await read(api+"/0002026")).id==="2026","leading-zero API route resolves legacy ID");
  const links=["/news/article-2026","/news/article-2026-2","/news/independent-id-2026"];
  const allLinks=async()=>await evaluate(`[...document.querySelectorAll('main a')].map(a=>new URL(a.href).pathname)`);
  await cdp("Network.setBlockedURLs",{urls:["https://*"]});
  await setViewport(1440,900);
  await navigate("/");
  const home=await allLinks();
  check(links.every(p=>home.includes(p))&&!home.includes("/news/2026"),"homepage lead and latest use correct canonical story links");
  await navigate("/news?categoryId="+a.categoryId);
  const archive=await allLinks();
  check(links.every(p=>archive.includes(p))&&!archive.includes("/news/2026"),"archive cards preserve all three story identities");
  await screenshot("issue-45-archive");
  await navigate("/section/"+a.category.slug);
  const section=await allLinks();
  check(links.every(p=>section.includes(p))&&!section.includes("/news/2026"),"section cards use same article paths");
  await setViewport(390,844);
  for(const [path, canonical, title] of [
      [links[0],links[0],"2026"],[links[1],links[1],"2026"],["/news/2026",links[2],"Independent ID 2026"],
      ["/news/0002026",links[2],"Independent ID 2026"],["/news/"+a.id,links[0],"2026"]]) {
    await navigate(path);
    await waitFor(async()=>await evaluate(`document.querySelector("#article-headline")?.innerText===${JSON.stringify(title)}`),path+" story");
    check(await evaluate(`document.querySelector('link[rel=canonical]').href===${JSON.stringify(baseUrl+canonical)} && document.querySelector('meta[property="og:url"]').content===${JSON.stringify(baseUrl+canonical)}`),path+" canonical and OpenGraph identify correct story");
    check(await evaluate(`JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent).url===${JSON.stringify(baseUrl+canonical)}`),path+" JSON-LD uses same article URL");
    check(await evaluate(`new URL([...document.querySelectorAll("article a")].find(a=>a.textContent.trim()==="Suggest a correction").href).searchParams.get("articleUrl")===${JSON.stringify(baseUrl+canonical)}`),path+" correction link uses same article URL");
    await evaluate(`window.slugShare=[];Object.defineProperty(navigator,"share",{configurable:true,value:async payload=>window.slugShare.push(payload)})`);
    await evaluate(`document.querySelector('article button[aria-label="Bagikan artikel"]').click()`);
    await waitFor(async()=>await evaluate(`window.slugShare?.length===1`),"share "+path);
    check(await evaluate(`window.slugShare[0].url===${JSON.stringify(baseUrl+canonical)}`),path+" share sends canonical story URL");
    if(path===links[0]){
      await waitFor(async()=>await evaluate(`[...document.querySelectorAll('section[aria-labelledby=related-articles-title] a')].some(a=>a.getAttribute("href")===${JSON.stringify(links[1])})`),"related numeric title");
      check(await evaluate(`[...document.querySelectorAll('section[aria-labelledby=related-articles-title] article a')].every(a=>!["/news/2026",${JSON.stringify(links[0])}].includes(a.getAttribute("href")))`),"related cards never link another story's numeric ID or current article");
      await screenshot("issue-45-numeric-title");
    }
    if(path==="/news/2026") await screenshot("issue-45-independent-id");
  }
  await navigate(links[1]);
  await evaluate(`[...document.querySelectorAll("article a")].find(a=>a.textContent.trim()==="Suggest a correction").click()`);
  await waitFor(async()=>await evaluate(`location.pathname==="/contact"&&document.querySelector('[name=articleUrl]')?.value===${JSON.stringify(baseUrl+links[1])}`),"numeric-title correction prefill");
  check(await evaluate(`document.querySelector('[name=topic]').value==="correction"`),"mobile correction prefill retains correct numeric-title article");
  await screenshot("issue-45-correction");
  const xml=await (await fetch(baseUrl+"/sitemap.xml")).text();
  check(links.every(p=>xml.includes("<loc>"+baseUrl+p+"</loc>"))&&!xml.includes("<loc>"+baseUrl+"/news/2026</loc>"),"actual sitemap emits intended canonical URLs, not numeric aliases");
  for(const path of ["/news/9223372036854775808","/news/000777777"]){
    const response=await fetch(baseUrl+path);
    const html=await response.text();
    check(response.status===404 && !html.includes('property="og:url"'),path+" returns normal not-found without unintended metadata");
  }
}

async function verifyPolicyBrowser() {
  const enabled=process.env.NEXT_PUBLIC_TEST_SHOW_PRODUCTS==="1";
  const state=enabled?"on":"off";
  const paths=[
    ["/about","About NMDC Feed"],
    ["/about/editorial","Editorial standards",["Purpose and responsibility","Sourcing and accuracy","Editorial review and publication","Corrections and updates","Sponsorship and independence","Reach the newsroom"]],
    ["/privacy-notice","Privacy Notice",["Information submitted","Service providers and security","Retention and data requests"]],
    ["/cookie-notice","Cookie Notice",["Cookies this website uses","Analytics and advertising"]],
    ["/terms-of-use","Terms and Conditions",["Scope and status","Privacy and cookies"]],
    ["/accessibility","Accessibility",["Our commitment","Known limitations","Feedback"]],
  ];
  await cdp("Network.setBlockedURLs",{urls:["https://www.google.com/recaptcha/*","https://fonts.googleapis.com/*","https://fonts.gstatic.com/*","https://accounts.google.com/*"]});
  await setViewport(360,800);
  await navigate("/");
  for(const [path,title,headings] of paths) {
    check(await evaluate(`document.querySelector('footer a[href="${path}"]')!==null`),"footer links to "+path);
    await evaluate(`document.querySelector('footer a[href="${path}"]').click()`);
    await waitFor(async()=>await evaluate(`location.pathname===${JSON.stringify(path)} && document.querySelector("main h1")?.innerText.includes(${JSON.stringify(title)})`),"open "+path);
    check(await evaluate(`document.querySelector('link[rel=canonical]').href===${JSON.stringify(baseUrl+path)}`),path+" canonical");
    check(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`),path+" fits narrow mobile");
    check(await evaluate(`!/(Dexa|Nigeria|safety forms|fully compliant|does not use advertising cookies)/i.test(document.querySelector('main').innerText)&&![...document.querySelectorAll('main a')].some(a=>/^(mailto|tel):/.test(a.getAttribute("href")??""))`),path+" has no inherited company claim or fabricated contact");
    check(await evaluate(`!document.querySelector('footer a[href="/nmd-access"]')&&Boolean(document.querySelector('footer a[href="/products"]'))===${enabled}`),path+" retires professional discovery and preserves catalog gate "+state);
    if(headings) {
      check(await evaluate(`document.querySelector('main').textContent.includes("Policy status: Draft")`),path+" has explicit draft status");
      check(await evaluate(`${JSON.stringify(headings)}.every(h=>[...document.querySelectorAll('main h2')].some(node=>node.textContent.trim()===h))`),path+" contains required policy sections");
      check(await evaluate(`(() => {const anchors=[...document.querySelectorAll('nav[aria-label="On this page"] a')];return anchors.length>0&&anchors.every(a=>document.querySelectorAll(a.getAttribute("href")).length===1);})()`),path+" index anchors resolve uniquely");
      const last=await evaluate(`[...document.querySelectorAll('nav[aria-label="On this page"] a')].at(-1).getAttribute("href")`);
      await evaluate(`document.querySelector('nav[aria-label="On this page"] a[href="${last}"]').focus()`);
      check(await evaluate(`document.activeElement?.getAttribute("href")===${JSON.stringify(last)}`),path+" index link keyboard focus");
      await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Enter",code:"Enter",windowsVirtualKeyCode:13,text:"\r",unmodifiedText:"\r"});
      await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Enter",code:"Enter",windowsVirtualKeyCode:13});
      await waitFor(async()=>await evaluate(`location.hash===${JSON.stringify(last)}`),path+" index Enter navigation");
      await waitFor(async()=>await evaluate(`(() => {const t=document.querySelector(location.hash)?.getBoundingClientRect().top; return t>=0 && t<innerHeight;})()`),path+" scroll to section");
      check(await evaluate(`document.querySelector(location.hash)?.getBoundingClientRect().top<innerHeight`),path+" anchor destination visible");
      if(path==="/about/editorial") { await delay(850); await screenshot("issue-26-editorial-mobile-"+state); }
      if(path==="/privacy-notice") { await delay(850); await screenshot("issue-26-privacy-mobile-"+state); }
    }
  }
  await navigate("/about/editorial");
  await evaluate("document.activeElement?.blur()");
  let feedback=false;
  for(let i=0;i<50&&!feedback;i++){await key("Tab",9);feedback=await evaluate(`document.activeElement?.textContent.trim()==="Contact the team"`);}
  check(feedback,"keyboard tab sequence reaches newsroom contact");
  await navigate("/about/editorial");
  await evaluate(`document.querySelector('main a[href="/contact?topic=correction#contact-form"]').click()`);
  await waitFor(async()=>await evaluate(`location.pathname==="/contact"&&document.querySelector('[name=topic]')?.value==="correction"`),"editorial correction CTA");
  check(await evaluate(`document.querySelector('[name=articleUrl]').value===""`),"generic correction link preselects topic without fake article URL");
  await navigate("/news/synthetic-homepage-lead");
  await evaluate(`[...document.querySelectorAll("a")].find(a=>a.textContent.trim()==="Suggest a correction").click()`);
  await waitFor(async()=>await evaluate(`location.pathname==="/contact"&&document.querySelector('[name=topic]')?.value==="correction"&&document.querySelector('[name=articleUrl]')?.value===${JSON.stringify(baseUrl+"/news/synthetic-homepage-lead")}`),"article correction mobile");
  check(await evaluate(`document.querySelector('[name=articleUrl]').value===${JSON.stringify(baseUrl+"/news/synthetic-homepage-lead")}`),"live article correction preserves canonical prefill");
  await screenshot("issue-26-correction-mobile-"+state);
  await setViewport(1440,900);
  await navigate("/about/editorial");
  check(await evaluate(`document.querySelector("main h1").innerText==="Editorial standards"`),"editorial page works at desktop width");
  check(await evaluate(`getComputedStyle(document.querySelector("#purpose a")).display==="inline" && getComputedStyle(document.querySelector("#purpose a").parentElement).display!=="grid"`),"inline editorial link stays in paragraph flow");
  await delay(1000);
  await screenshot("issue-26-editorial-desktop-"+state);
}
async function verifyContactBrowser() {
  const count = async () => (await (await fetch(apiOrigin + "/__smoke-contact-count")).json()).count;
  const before = await count();
  await cdp("Network.setBlockedURLs", {urls:["https://www.google.com/recaptcha/*"]});
  await cdp("Page.addScriptToEvaluateOnNewDocument", {source:`
    window.syntheticCaptcha = {calls:0, release:null, reject:false};
    window.grecaptcha = {
      ready: fn => fn(),
      execute: (_site, options) => {
        if (options.action !== "contact_submit") return Promise.reject(new Error("Unexpected action"));
        const state=window.syntheticCaptcha;
        state.calls++;
        if (state.reject) return Promise.reject(new Error("Synthetic captcha failure"));
        return new Promise(resolve=>{state.release=()=>resolve("synthetic-contact-"+state.calls)});
      }
    };
  `});
  await setViewport(1440,900);
  await navigate("/contact");
  await waitFor(async()=>await evaluate(`!!document.querySelector('[name=topic]')`),"contact hydration");
  check(await evaluate(`document.querySelector('select[name="topic"]').value === "" &&
    [...document.querySelector('select[name="topic"]').options].slice(1).map(o=>o.value).join(",") === "news_tip,correction,partnership,feedback"`),"direct form shows four current topics without preselection");
  const submit = () => evaluate(`document.querySelector('#contact-form form button[type="submit"]').click()`);
  const status = async (value) => waitFor(async()=>await evaluate(`document.querySelector('#contact-form form [role="status"]').innerText.includes(${JSON.stringify(value)})`),value);
  await submit();
  await waitFor(async()=>await evaluate(`!!document.querySelector('#contact-fullName-error')`),"required field error");
  check(await evaluate(`document.querySelector('[name=fullName]').getAttribute("aria-describedby")==="contact-fullName-error" && window.syntheticCaptcha.calls===0`),"invalid direct submission identifies field before CAPTCHA");
  check(await count()===before,"invalid direct form makes no POST");
  const field = async (name,value) => {
    await evaluate(`(() => {const el=document.querySelector('[name="${name}"]');el.focus();el.select?.();})()`);
    await cdp("Input.insertText",{text:value});
  };
  await field("fullName","Synthetic Reader");
  await field("email","reader@example.test");
  await field("message","A synthetic news tip");
  await evaluate(`(() => {const el=document.querySelector('[name=topic]');el.value="news_tip";el.dispatchEvent(new Event("change",{bubbles:true}));})()`);
  await submit();
  await waitFor(async()=>await evaluate(`window.syntheticCaptcha.release!==null`),"direct CAPTCHA");
  await evaluate(`window.syntheticCaptcha.release()`);
  await status("message has been received");
  check(await count()===before+1,"direct news tip submits exactly once");
  await navigate("/news/synthetic-homepage-lead");
  const href = await evaluate(`[...document.querySelectorAll("a")].find(a=>a.textContent.trim()==="Suggest a correction").getAttribute("href")`);
  check(href.includes("topic=correction"),"live article links to correction form");
  await setViewport(390,844);
  await navigate(href);
  check(await evaluate(`document.querySelector('[name=topic]').value==="correction" && document.querySelector('[name=articleUrl]').value==="http://127.0.0.1:5173/news/synthetic-homepage-lead"`),"correction form prefills canonical URL and topic");
  await field("fullName","Synthetic Reader");
  await field("email","reader@example.test");
  await field("message","field error");
  await submit();
  await waitFor(async()=>await evaluate(`window.syntheticCaptcha.release !== null`),"pending CAPTCHA");
  check(await evaluate(`document.querySelector('#contact-form form button[type="submit"]').disabled`),"submit disabled during CAPTCHA");
  await evaluate(`document.querySelector('#contact-form form').requestSubmit();window.syntheticCaptcha.release()`);
  await status("highlighted fields");
  check(await count()===before+2,"double submission while CAPTCHA pending generates one request");
  check(await evaluate(`document.querySelector('#contact-message-error').innerText === "Synthetic field error"`),"API field error is localized");
  await evaluate(`document.querySelector("#contact-message-error").scrollIntoView({block:"center"})`);
  await delay(300);
  await screenshot("issue-19-contact-mobile-field-error");
  for (const [message, expected] of [["captcha rejected","Captcha verification failed"],["rate limited","Too many requests"],["server error","could not send"]]) {
    await field("message",message);
    await evaluate(`window.syntheticCaptcha.release=null`);
    await submit();
    await waitFor(async()=>await evaluate(`window.syntheticCaptcha.release!==null`),"fresh CAPTCHA");
    await evaluate(`window.syntheticCaptcha.release()`);
    await status(expected);
    check(await evaluate(`!document.querySelector('#contact-form form button[type="submit"]').disabled`),"retry enabled after "+message);
  }
  await field("message","A synthetic correction");
  await evaluate(`window.syntheticCaptcha.release=null;window.syntheticCaptcha.reject=true`);
  await submit();await status("Captcha verification is not ready");
  check(await count()===before+5,"client CAPTCHA rejection makes no POST");
  await evaluate(`window.syntheticCaptcha.reject=false;document.querySelector('#contact-form form button[type="submit"]').focus()`);
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Enter",code:"Enter",windowsVirtualKeyCode:13,text:"\r",unmodifiedText:"\r"});
  await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Enter",code:"Enter",windowsVirtualKeyCode:13});
  await waitFor(async()=>await evaluate(`window.syntheticCaptcha.release!==null`),"keyboard CAPTCHA");
  await evaluate(`window.syntheticCaptcha.release()`);
  await status("message has been received");
  check(await count()===before+6,"successful retry submits exactly once");
  check(await evaluate(`document.querySelector('[name=fullName]').value==="" && document.querySelector('[name=articleUrl]').value==="" && document.querySelector('[name=message]').value===""`),"successful form clears personal fields");
  await screenshot("issue-19-contact-mobile-success");
  await navigate("/contact?topic=correction&articleUrl="+encodeURIComponent("https://evil.example.test/news/example"));
  check(await evaluate(`document.querySelector('[name=articleUrl]').value===""`),"foreign URL is not prefilled");
}

async function articleDiagnosticSnapshot(evaluateWith = evaluate) {
  return evaluateWith(`(() => {
    const visible = (element) => {
      if (!element) return false;
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
    };
    return {
      url: location.origin + location.pathname,
      title: document.title,
      readyState: document.readyState,
      mainCount: document.querySelectorAll('main').length,
      headings: [...document.querySelectorAll('h1, h2')].slice(0, 12).map((heading) => ({
        tag: heading.tagName.toLowerCase(),
        text: heading.innerText.trim().replace(/\\s+/g, ' ').slice(0, 160),
        visible: visible(heading),
        inMain: Boolean(heading.closest('main')),
      })),
      articleSummaries: [...document.querySelectorAll('article')].slice(0, 5).map((article) =>
        article.innerText.trim().replace(/\\s+/g, ' ').slice(0, 240)),
      bodyText: document.body?.innerText.trim().replace(/\\s+/g, ' ').slice(0, 500) ?? '',
    };
  })()`);
}

async function diagnoseArticleNavigationFailure(label, path, originalError) {
  console.error(`ISSUE6_ARTICLE_NAV_FAILURE ${JSON.stringify({ label, expectedPath: path })}`);
  try {
    console.error(`ISSUE6_ARTICLE_DOM ${JSON.stringify(await articleDiagnosticSnapshot())}`);
  } catch (diagnosticError) {
    console.error(`ISSUE6_ARTICLE_DOM_ERROR ${sanitizedMessage(diagnosticError.message)}`);
  }
  console.error(`ISSUE6_ARTICLE_NETWORK ${JSON.stringify(networkDiagnostics.slice(-50))}`);
  console.error(`ISSUE6_PAGE_EXCEPTIONS ${JSON.stringify(pageExceptions.slice(-20))}`);
  try {
    const failureScreenshot = `issue-6-home-${label}-failure`;
    await screenshot(failureScreenshot);
    console.error(`ISSUE6_FAILURE_SCREENSHOT ${failureScreenshot}.png`);
  } catch (diagnosticError) {
    console.error(`ISSUE6_FAILURE_SCREENSHOT_ERROR ${sanitizedMessage(diagnosticError.message)}`);
  }

  const expectedTitle = label === "lead" ? "Synthetic homepage lead" : "Synthetic latest story three";
  console.error(`ISSUE6_BEFORE_HYDRATION ${JSON.stringify(await directNavigationComparison(path, expectedTitle, true))}`);
  console.error(`ISSUE6_DIRECT_NAVIGATION_COMPARISON ${JSON.stringify(await directNavigationComparison(path, expectedTitle))}`);
  throw originalError;
}

async function directNavigationComparison(path, expectedTitle, disableScripts = false) {
  let target;
  let comparisonSocket;
  let directCdp;
  let directEvaluate;
  const directPending = new Map();
  let directSequence = 0;
  let documentLoaded = false;
  const result = { attempted: true, url: `${baseUrl}${path}`, target: "fresh about:blank page", mode: diagnosticDev ? "development" : "production", scriptsDisabled: disableScripts };

  try {
    networkDiagnostics.length = 0;
    pageExceptions.length = 0;
    requestsById.clear();
    const response = await fetch(`http://127.0.0.1:${cdpPort}/json/new?${encodeURIComponent("about:blank")}`, { method: "PUT" });
    if (!response.ok) throw new Error(`Chrome could not create comparison target (${response.status})`);
    target = await response.json();
    comparisonSocket = new WebSocket(target.webSocketDebuggerUrl);
    await Promise.race([
      new Promise((resolve, reject) => {
        comparisonSocket.addEventListener("open", resolve, { once: true });
        comparisonSocket.addEventListener("error", reject, { once: true });
      }),
      delay(10000).then(() => { throw new Error("Timed out opening direct-navigation comparison target"); }),
    ]);
    comparisonSocket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.method) {
        if (message.method === "Page.loadEventFired") documentLoaded = true;
        recordCdpEvent(message);
        return;
      }
      const waiter = directPending.get(message.id);
      if (!waiter) return;
      directPending.delete(message.id);
      clearTimeout(waiter.timer);
      if (message.error) waiter.reject(new Error(message.error.message));
      else waiter.resolve(message.result ?? {});
    });

    directCdp = (method, params = {}) => {
      const id = ++directSequence;
      const pendingResult = new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          directPending.delete(id);
          reject(new Error(`CDP timeout for direct ${method}`));
        }, 15000);
        directPending.set(id, { resolve, reject, timer });
      });
      comparisonSocket.send(JSON.stringify({ id, method, params }));
      return pendingResult;
    };
    directEvaluate = async (expression) => {
      const evaluated = await directCdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (evaluated.exceptionDetails) throw new Error(evaluated.exceptionDetails.text ?? "Direct comparison evaluate failed");
      return evaluated.result?.value;
    };

    await directCdp("Page.enable");
    await directCdp("Runtime.enable");
    await directCdp("Network.enable");
    await directCdp("Log.enable");
    if (disableScripts) {
      await directCdp("DOM.enable");
      await directCdp("Emulation.setScriptExecutionDisabled", { value: true });
    }
    documentLoaded = false;
    const navigation = await directCdp("Page.navigate", { url: `${baseUrl}${path}` });
    if (navigation.errorText) throw new Error(`Page.navigate failed: ${sanitizedMessage(navigation.errorText)}`);
    if (disableScripts) {
      await waitFor(() => documentLoaded, "script-disabled document load", 15000);
      const { root } = await directCdp("DOM.getDocument", { depth: 0 });
      const counts = {};
      for (const selector of ["html", "head", "body", "main", "article", "article header h1", "script[type='application/ld+json']"]) {
        const { nodeIds } = await directCdp("DOM.querySelectorAll", { nodeId: root.nodeId, selector });
        counts[selector] = nodeIds.length;
      }
      const { nodeId } = await directCdp("DOM.querySelector", { nodeId: root.nodeId, selector: "article header h1" });
      const headingMarkup = nodeId ? (await directCdp("DOM.getOuterHTML", { nodeId })).outerHTML : null;
      return { ...result, loaderId: navigation.loaderId ?? null, counts, headingMarkup: headingMarkup ? sanitizedMessage(headingMarkup, 400) : null };
    }
    await waitFor(async () => (await directEvaluate("document.readyState")) === "complete", "fresh direct article document", 10000);
    await waitFor(async () => await directEvaluate(`document.querySelector('article header h1')?.innerText.trim() === ${JSON.stringify(expectedTitle)}`), "fresh direct article heading", 10000);
    // A server-rendered heading can be visible before hydration. Preserve the
    // post-render exception buffer and compare the actual DOM after it settles.
    await delay(2000);
    return { ...result, loaderId: navigation.loaderId ?? null, dom: await articleDiagnosticSnapshot(directEvaluate), network: networkDiagnostics.slice(-50), exceptions: pageExceptions.slice(-20) };
  } catch (error) {
    let dom;
    try {
      if (directEvaluate) dom = await articleDiagnosticSnapshot(directEvaluate);
    } catch {}
    console.error(`ISSUE6_DIRECT_NAV_DOM ${JSON.stringify(dom ?? null)}`);
    console.error(`ISSUE6_DIRECT_NAV_NETWORK ${JSON.stringify(networkDiagnostics.slice(-50))}`);
    console.error(`ISSUE6_DIRECT_NAV_EXCEPTIONS ${JSON.stringify(pageExceptions.slice(-20))}`);
    return { ...result, error: sanitizedMessage(error.message), dom: dom ?? null, network: networkDiagnostics.slice(-50), exceptions: pageExceptions.slice(-20) };
  } finally {
    if (comparisonSocket?.readyState === WebSocket.OPEN) comparisonSocket.close();
    if (target?.id) {
      try { await fetch(`http://127.0.0.1:${cdpPort}/json/close/${encodeURIComponent(target.id)}`); } catch {}
    }
    for (const waiter of directPending.values()) clearTimeout(waiter.timer);
  }
}

async function stop(child) {
  if (!child || child.exitCode !== null) return;
  try {
    if (child.pid) process.kill(-child.pid, "SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
}

// Inspect the actual Next-rendered metadata response. The no-image fixture
// must never produce an empty asset link, while an image retains asset/social URLs.
async function verifyArticleMetadata() {
  const sourceHead = async (slug) => {
    const response = await fetch(`${baseUrl}/news/${slug}`, { signal: AbortSignal.timeout(55000) });
    assert.equal(response.status, 200, `${slug} returns HTTP 200`);
    const html = await response.text();
    const match = html.match(/<head(?:\s[^>]*)?>[\s\S]*?<\/head>/i);
    assert.ok(match, `${slug} must have a document head`);
    return match[0];
  };
  const assetLinks = (head) => [...head.matchAll(/<link\b[^>]*\brel=["']assets["'][^>]*>/gi)].map((match) => match[0]);
  for (const slug of ["synthetic-homepage-lead", "synthetic-latest-three"]) {
    check(assetLinks(await sourceHead(slug)).length === 0, `${slug} omits assets metadata when thumbnail is absent`);
  }
  const imageHead = await sourceHead("synthetic-article-with-thumbnail");
  const expectedAsset = "http://127.0.0.1:8081/fixtures/upload/c_fill,w_300/v1/cover.png";
  const expectedSocial = "http://127.0.0.1:8081/fixtures/upload/c_fill,w_1200/v1/cover.png";
  const links = assetLinks(imageHead);
  check(links.length === 1 && links[0].includes(`href="${expectedAsset}"`), "article thumbnail preserves its non-empty transformed asset link");
  check([...imageHead.matchAll(/<meta\b[^>]*>/gi)].some(([tag]) => tag.includes('property="og:image"') && tag.includes(`content="${expectedSocial}"`)), "article thumbnail preserves Open Graph image metadata");
  check([...imageHead.matchAll(/<meta\b[^>]*>/gi)].some(([tag]) => tag.includes('name="twitter:image"') && tag.includes(`content="${expectedSocial}"`)), "article thumbnail preserves Twitter image metadata");
}

// Inspect complete real SSR documents, not just isolated metadata helpers.
async function verifyArticleSeoContract() {
  const decode = value => value.replace(/&(amp|lt|gt|quot|#x27|#39);/g, (_all, entity) =>
    ({ amp:"&", lt:"<", gt:">", quot:'"', "#x27":"'", "#39":"'" })[entity]);
  const source = async (path, expectedStatus = 200) => {
    const response = await fetch(baseUrl + path, { signal: AbortSignal.timeout(55000) });
    assert.equal(response.status, expectedStatus, path);
    return response.text();
  };
  const parse = html => {
    const head = html.match(/<head(?:\s[^>]*)?>[\s\S]*?<\/head>/i)?.[0] ?? "";
    const tags = [...head.matchAll(/<(?:meta|link)\b[^>]*>/gi)].map(([tag]) => {
      return Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, name, value]) => [name,decode(value)]));
    });
    const values = name => tags.filter(tag => (tag.property ?? tag.name) === name).map(tag => tag.content);
    const scripts = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
    return { tags, values, scripts, article: scripts.map(match=>JSON.parse(match[1])).find(value=>value["@type"]==="NewsArticle") };
  };
  const canonical = baseUrl + "/news/synthetic-metadata-correction";
  const paths = ["/news/synthetic-metadata-correction?preview=false", "/news/9601?utm_source=fixture"];
  const title = 'Reviewed correction: "A & B" <C> </script>';
  const description = 'Corrected "A & B" <C> </script>';
  const published = "2026-12-20T09:00:00.000Z";
  const corrected = "2026-12-31T10:00:00.000Z";
  const cover = apiOrigin + "/fixtures/article-cover.svg";
  const validate = (html, expectedTitle, expectedDescription, expectedDate, expectedImage) => {
    const p = parse(html);
    const canonicalTags = p.tags.filter(t=>t.rel==="canonical");
    check(canonicalTags.length === 1 && canonicalTags[0].href === canonical, "single absolute slug canonical");
    check(p.values("og:url").length === 1 && p.values("og:url")[0] === canonical && p.article?.url === canonical && p.article.mainEntityOfPage === canonical, "Open Graph and NewsArticle use identical canonical");
    check(p.values("og:title")[0]===expectedTitle && p.values("twitter:title")[0]===expectedTitle && p.article?.headline===expectedTitle, "social headline and JSON-LD match approved headline");
    check(p.values("description")[0]===expectedDescription && p.values("og:description")[0]===expectedDescription && p.values("twitter:description")[0]===expectedDescription && p.article?.description===expectedDescription, "plain-text descriptions match all metadata, without double encoding");
    check(p.article.datePublished===published && p.values("article:published_time")[0]===published && p.article.dateModified===expectedDate && p.values("article:modified_time")[0]===expectedDate, "first publication and live modification dates agree");
    check(p.values("og:image").length===1 && p.values("og:image")[0]===expectedImage && p.values("twitter:image")[0]===expectedImage && p.article.image?.[0]===expectedImage, "approved cover agrees in Open Graph, Twitter and JSON-LD");
    check(p.article.publisher.name==="NMDC Feed" && p.article.publisher.url===baseUrl+"/" && p.article.publisher.logo.url.startsWith(baseUrl+"/"), "publisher uses verified brand and configured origin");
    check(p.scripts.length===1 && !p.scripts[0][1].includes("<") && !html.includes('window.metadataAttack=true'), "single parseable JSON-LD with script-breaking characters escaped and hidden script excluded");
    check(!p.values("og:locale").includes("en_NG") && !p.values("og:locale").length, "unconfirmed publication locale omitted, not inherited Nigeria locale");
  };
  validate(await source(paths[0]), "Synthetic original approved headline", "Original approved description.", published, apiOrigin+"/fixtures/upload/c_fill,w_1200/v1/cover.png");
  // Approve only the synthetic fixture, then exercise the actual production
  // Next route's cache invalidation (never a live database or hosted API).
  check((await fetch(apiOrigin+"/__smoke-metadata-correction",{method:"POST"})).ok,"synthetic correction approved");
  const revalidation = await fetch(baseUrl+"/api/revalidate", {
    method:"POST", headers:{"content-type":"application/json","x-revalidate-secret":fixtureRevalidateSecret},
    body:JSON.stringify({tags:["news"],paths:["/news/synthetic-metadata-correction","/news/9601"]}),
  });
  check(revalidation.ok,"actual Next revalidation accepted the synthetic news update");
  for (const path of paths) {
    await waitFor(async()=>parse(await source(path)).article?.headline===title, "corrected approved metadata at "+path);
    const html = await source(path);
    validate(html, title, description, corrected, cover);
    check(!html.includes("Original approved description."),"stale approved description no longer appears after correction");
  }
  const empty = parse(await source("/news/synthetic-metadata-empty"));
  check(empty.values("description")[0]==="Read the latest published news and insights on NMDC Feed.","empty summary and body use neutral nonempty description");
  check(!empty.values("og:image").length && !empty.values("twitter:image").length && !empty.article.image && !empty.tags.some(t=>t.rel==="assets"),"invalid image scheme omitted from all previews and asset links");
  check(empty.values("twitter:card")[0]==="summary" && !empty.article.author && !empty.values("author").length,"no fabricated author or large-image preview");
  const body = parse(await source("/news/synthetic-metadata-body-fallback"));
  check(body.values("description")[0]==="Fallback & wisdom." && body.article.description==="Fallback & wisdom.","clean body excerpt is safe fallback with literal ampersand");
  for (const path of ["/news/synthetic-missing-article","/news/synthetic-private-api-row","/news/synthetic-section-story-14"]) {
    const html = await source(path,404);
    const p = parse(html);
    check(!p.article && !p.tags.some(t=>t.rel==="canonical") && !p.values("og:url").length && !p.values("og:image").length && !html.includes("PRIVATE DRAFT METADATA SENTINEL") && !html.includes("PRIVATE DRAFT DESCRIPTION SENTINEL"),"missing/private/deleted article exposes no article metadata: "+path);
    check(p.values("robots").some(v=>v.includes("noindex")),"missing/private/deleted route is noindex: "+path);
  }
}

async function verifyCorrectedArticleBrowser() {
  const title = 'Reviewed correction: "A & B" <C> </script>';
  const description = 'Corrected "A & B" <C> </script>';
  await setViewport(1440,900);
  await navigate("/news/9601?preview=true");
  await waitFor(()=>evaluate(`document.querySelector("#article-headline")?.innerText===${JSON.stringify(title)}`),"corrected headline visible");
  check(await evaluate(`document.querySelector("article header p")?.innerText===${JSON.stringify(description)} && !window.metadataAttack`),"visible correction description matches decoded metadata, no script execution");
  check(await evaluate(`document.querySelector('meta[property="og:title"]').content===document.querySelector("#article-headline").innerText && document.querySelector('meta[name="description"]').content===document.querySelector("article header p").innerText`),"actual browser title/description equal rendered live metadata");
  check(await evaluate(`[...document.querySelectorAll("article header time")].map(t=>t.dateTime).join("|")==="2026-12-20T09:00:00.000Z|2026-12-31T10:00:00.000Z"`),"visible first publication and correction modification match metadata");
  await waitFor(()=>evaluate('document.querySelector("article figure img")?.naturalWidth===960'),"approved correction cover loaded");
  await screenshot("issue-17-corrected-desktop");
  await setViewport(360,800);
  await delay(250);
  check(await evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth'),"corrected headlines and descriptions fit mobile width");
  await evaluate(`document.querySelector('nav[aria-label="Jejak halaman"] a[href="/news"]').focus()`);
  let focused=false;
  for(let i=0;i<8&&!focused;i++){await key("Tab",9);focused=await evaluate('document.activeElement===document.querySelector("article button[aria-label=\\"Bagikan artikel\\"]")');}
  check(focused,"keyboard reaches share on corrected article");
  await screenshot("issue-17-corrected-mobile");
}

const sectionPath = "/section/synthetic-section";
const sectionCardHrefs = (first, last) => Array.from({ length: last - first + 1 }, (_, i) => `/news/synthetic-section-story-${String(first + i).padStart(2, "0")}`);

async function verifySectionRoutes() {
  async function html(path, expectedStatus) {
    const response = await fetch(baseUrl + path, { signal: AbortSignal.timeout(55000) });
    check(response.status === expectedStatus, `${path} returns HTTP ${expectedStatus}`);
    return response.text();
  }
  const articles = (source) => [...source.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/gi)].map(m => m[0]).map(article => article.match(/href="(\/news\/[^"?]+)"/)?.[1]).filter(Boolean);
  const page2 = await html(`${sectionPath}?page=2`, 200);
  check(page2.includes("Synthetic section description."), "section description appears");
  check(JSON.stringify(articles(page2)) === JSON.stringify(sectionCardHrefs(10, 11)), "page 2 contains exactly the two remaining published section cards in date order");
  const canonical = (source) => source.match(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"[^>]*>/)?.[1];
  check(canonical(page2) === `${baseUrl}${sectionPath}?page=2`, "page 2 canonical retains section slug and page");
  const page1 = await html(sectionPath, 200);
  check(JSON.stringify(articles(page1)) === JSON.stringify(sectionCardHrefs(1, 9)), "page 1 contains newest nine published section cards; no sibling, draft or deleted items");
  check(canonical(page1) === `${baseUrl}${sectionPath}`, "page 1 canonical omits redundant page query");
  const legacy = await html("/news?categoryId=9201", 200);
  check(JSON.stringify(articles(legacy)) === JSON.stringify(sectionCardHrefs(1, 9)), "legacy numeric category filter still works");
  const empty = await html("/section/synthetic-empty-section", 200);
  check(empty.includes("Belum ada berita") && articles(empty).length === 0, "active empty section renders explicit empty state");
  for (const slug of ["synthetic-inactive-section", "synthetic-deleted-section", "unknown-section"]) await html(`/section/${slug}`, 404);
  const lookupOutage = await html("/section/synthetic-lookup-outage", 200);
  check(lookupOutage.includes("Rubrik sementara tidak tersedia") && !lookupOutage.includes("Belum ada berita"), "lookup outage is not reported as missing or empty");
  const feedOutage = await html("/section/synthetic-feed-outage", 200);
  check(feedOutage.includes("Berita rubrik sementara tidak tersedia") && !feedOutage.includes("Belum ada berita"), "feed outage is distinct from empty section");
}

async function verifySectionBrowser() {
  const cards = () => evaluate(`Array.from(document.querySelectorAll('#section-stories article a[href^="/news/"]'), anchor => anchor.getAttribute('href'))`);
  const exact = async (first, last) => JSON.stringify(await cards()) === JSON.stringify(sectionCardHrefs(first, last));
  await setViewport(1440, 900);
  await navigate(`${sectionPath}?page=2`);
  await waitFor(() => exact(10, 11), "section page 2 cards");
  check(await evaluate('document.querySelector("main h1")?.innerText.trim()') === "Synthetic Section", "page 2 directly renders section heading");
  check(await exact(10, 11), "browser page 2 displays only the two live section stories");
  check(await evaluate(`Array.from(document.querySelectorAll('#section-stories article')).every(card => card.innerText.includes('Gambar belum tersedia') && !card.querySelector('img'))`), "thumbnail-less section cards render a local no-image fallback");
  check(await evaluate(`document.querySelector('nav[aria-label="Section pagination"] [aria-current="page"]')?.innerText.trim()`) === "2", "pagination selects page 2");
  await screenshot("issue-8-section-desktop");
  await evaluate(`(() => {
    window.sectionProgressSeen = false;
    new MutationObserver(() => {
      if (document.querySelector('[role="progressbar"][aria-label="Loading page"]')) window.sectionProgressSeen = true;
    }).observe(document.body, { childList: true, subtree: true });
    document.querySelector('nav[aria-label="Section pagination"] a[rel="prev"]').click();
  })()`);
  await waitFor(async () => await evaluate('location.pathname + location.search') === sectionPath && await exact(1, 9), "Previous to page 1 and its correct card list");
  check(await exact(1, 9), "Previous returns to newest nine articles in the same section");
  check(await evaluate("window.sectionProgressSeen === true"), "existing navigation progress indicator appears during section pagination");
  await waitFor(() => evaluate(`!document.querySelector('[role="progressbar"][aria-label="Loading page"]')`), "navigation progress to clear");
  check(true, "navigation progress clears after section pagination");
  await setViewport(390, 844);
  await navigate(`${sectionPath}?page=2`);
  await waitFor(() => exact(10, 11), "mobile section page 2 cards");
  check(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), "mobile section has no horizontal overflow at 390px");
  await evaluate('Array.from(document.querySelectorAll("#section-stories article a")).at(-1).focus()');
  await key("Tab", 9);
  check(await evaluate(`document.activeElement === document.querySelector('nav[aria-label="Section pagination"] a[rel="prev"]')`), "Tab reaches the Previous pagination link");
  await screenshot("issue-8-section-mobile");
  await evaluate(`document.querySelector('nav[aria-label="Section pagination"]').scrollIntoView({ block: "center" })`);
  await screenshot("issue-8-section-mobile-pagination");
  await key("Enter", 13);
  await waitFor(async () => await evaluate('location.pathname + location.search') === sectionPath && await exact(1, 9), "keyboard Previous navigation");
  check(await exact(1, 9), "Enter on Previous opens page 1");
  await navigate("/section/synthetic-empty-section");
  check(await evaluate('document.querySelector("main").innerText.includes("Belum ada berita")'), "browser renders active empty state");
  await screenshot("issue-8-section-empty");
  await navigate("/section/synthetic-feed-outage");
  check(await evaluate('document.querySelector("main [role=alert]")?.innerText.includes("Berita rubrik sementara tidak tersedia")'), "browser renders feed outage independently of empty state");
  await screenshot("issue-8-section-outage");
}

const filteredSearch = "/news?q=summary&categoryId=9201&page=2";

async function verifyNewsSearchBrowser() {
  const route = (q, categoryId, page) => evaluate(`(() => {
    const p = new URLSearchParams(location.search);
    return location.pathname === '/news' && p.get('q') === ${JSON.stringify(q)} && p.get('categoryId') === ${JSON.stringify(categoryId)} && (p.get('page') || '1') === ${JSON.stringify(String(page))};
  })()`);
  const cards = () => evaluate(`Array.from(document.querySelectorAll('#news-search-results article a[href^="/news/"]'), a => a.getAttribute('href'))`);
  const exact = async (first,last) => JSON.stringify(await cards()) === JSON.stringify(sectionCardHrefs(first,last));
  const sameAfterDebounce = async (q, categoryId, page) => { await delay(700); return route(q, categoryId, page); };
  await setViewport(1440,900);
  await navigate(filteredSearch);
  await waitFor(() => exact(10,11), "filtered page 2 contains summary matches");
  check(await sameAfterDebounce("summary","9201",2), "bookmarked filtered page 2 survives the 400ms debounce");
  check(await exact(10,11), "page 2 lists only the two remaining live summary matches");
  check(await evaluate(`document.querySelector('nav[aria-label="News pagination"] [aria-current="page"]')?.innerText.trim()`) === "2", "search pagination exposes current page");
  check(await evaluate(`Boolean(document.querySelector('nav[aria-label="News pagination"] span[aria-label="Berikutnya page"][aria-disabled="true"]')) && !document.querySelector('nav[aria-label="News pagination"] a[aria-label="Berikutnya page"]')`), "last-page next control is noninteractive");
  await screenshot("issue-9-filtered-page-2");
  await cdp("Page.reload", { ignoreCache: true });
  await waitFor(async () => await evaluate("performance.getEntriesByType('navigation')[0]?.type === 'reload' && document.readyState === 'complete'") && await exact(10,11), "reloaded page 2");
  check(await sameAfterDebounce("summary","9201",2), "reload retains search, category and page");
  await evaluate(`document.querySelector('nav[aria-label="News pagination"] a[rel="prev"]').click()`);
  await waitFor(async () => await route("summary","9201",1) && await exact(1,9), "filtered previous page");
  check(await sameAfterDebounce("summary","9201",1), "Previous preserves search and category");
  check(await evaluate(`Boolean(document.querySelector('nav[aria-label="News pagination"] span[aria-label="Sebelumnya page"][aria-disabled="true"]')) && !document.querySelector('nav[aria-label="News pagination"] a[aria-label="Sebelumnya page"]')`), "first-page previous control is noninteractive");
  await evaluate("history.back()");
  await waitFor(async () => await route("summary","9201",2) && await exact(10,11), "Back restores page 2");
  check(await sameAfterDebounce("summary","9201",2), "browser Back restores filtered page 2 and does not reset it");
  // Re-selecting the already active category is not a genuine filter edit.
  await evaluate(`document.querySelector('[aria-label="Rubrik berita"] a[aria-current="true"]').click()`);
  check(await sameAfterDebounce("summary","9201",2), "reselecting active category leaves the current page intact");
  await evaluate(`Array.from(document.querySelectorAll('[aria-label="Rubrik berita"] a')).find(a=>a.innerText.trim().toLowerCase()==='synthetic sibling section').click()`);
  await waitFor(() => route("summary","9204",1), "new category resets page");
  check(await sameAfterDebounce("summary","9204",1), "genuine category edit resets the page and preserves query");
  await evaluate("history.back()");
  await waitFor(async () => await route("summary","9201",2) && await exact(10,11), "Back to prior category/page");
  check(await sameAfterDebounce("summary","9201",2), "Back restores section-filtered page 2");
  // An actual input edit triggers the debounce and resets page; no hydration effect does.
  await evaluate(`(() => { const input=document.querySelector('input[name="q"]'); input.focus(); input.select(); })()`);
  await cdp("Input.insertText", { text: "summary 10" });
  await waitFor(async () => await route("summary 10","9201",1) && await exact(10,10), "edited summary-only query and page reset");
  check(await sameAfterDebounce("summary 10","9201",1), "genuine query edit resets page but preserves category");
  check(await exact(10,10), "summary-only phrase shows the one published match");
  await setViewport(390,844);
  await navigate(filteredSearch);
  await waitFor(() => exact(10,11), "mobile filtered page 2");
  check(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), "filtered page fits mobile width");
  await screenshot("issue-9-filtered-mobile");
  await navigate("/news?q=impossible-fixture-phrase&categoryId=9201&page=2");
  check(await evaluate('document.querySelector("main").innerText.includes("Tidak ada hasil")'), "empty search has explicit empty state");
  await screenshot("issue-9-empty-search");
  await evaluate(`Array.from(document.querySelectorAll('main a[href="/news"]')).find(a=>a.innerText.trim()==='Hapus filter').click()`);
  await waitFor(() => route(null,null,1), "clear filters restores all news");
  check(await sameAfterDebounce(null,null,1), "Hapus filter resets query, category and page");
}

async function verifyArticleReadingBrowser() {
  const assert404 = async slug => {
    const res = await fetch(`${baseUrl}/news/${slug}`);
    check(res.status === 404, `${slug} is HTTP 404`);
  };
  await assert404("synthetic-missing-article");
  await assert404("synthetic-section-story-13"); // real fixture draft, excluded by public endpoint
  await assert404("synthetic-private-api-row"); // defense in depth if API unexpectedly returns draft
  await setViewport(1440,900);
  await navigate("/news/8101"); // historic numeric ID, no cover, plain text
  await waitFor(()=>evaluate('document.querySelector("#article-headline")?.innerText==="Synthetic homepage lead"'),"legacy article");
  check(await evaluate('document.querySelectorAll("main").length===1&&document.querySelectorAll("main h1").length===1'),"legacy article has one main and headline");
  check(await evaluate(`document.querySelector(".article-plain-text")?.innerText.includes("Second plain-text paragraph")`),"legacy plain-text content retained");
  check(await evaluate('!document.querySelector("article[aria-labelledby=article-headline] figure")'),"missing cover omits empty image area");
  await screenshot("issue-10-legacy-desktop");
  await navigate("/news/synthetic-rich-article");
  await waitFor(()=>evaluate('document.querySelector("#article-headline")?.innerText==="Synthetic accessible rich article"'),"rich article");
  await waitFor(()=>evaluate('!!document.querySelector("#related-articles-title")'),"independently loaded related stories");
  check(await evaluate('document.querySelectorAll("main").length===1&&document.querySelectorAll("main h1").length===1&&document.querySelector(".news-detail-content h2")?.textContent==="Body introduction"&&document.querySelector(".news-detail-content h3")?.textContent==="Details"'),"editor h1/h2 become semantically subordinate h2/h3");
  check(await evaluate(`document.querySelector("article header")?.innerText.includes("A genuine synthetic article summary.") && document.querySelector("article header")?.innerText.includes("Oleh Synthetic reporter") && document.querySelector("article header a[href='/section/synthetic-section']")?.textContent.includes("Synthetic Section")`),"summary, byline and permanent section link present");
  check(await evaluate(`[...document.querySelectorAll("article header time")].map(t=>t.dateTime).join("|")==="2026-12-27T10:00:00.000Z|2026-12-31T10:00:00.000Z"`),"publication and update times machine readable");
  check(await evaluate(`document.querySelector("article figure img")?.alt==="Synthetic article cover"&&!document.querySelector("article figure figcaption")`),"lead image uses alt and omits nonexistent credit");
  check(await evaluate(`document.querySelector(".news-detail-content ul li")?.innerText==="First bullet"&&document.querySelector(".news-detail-content ol li")?.innerText==="Step one"&&document.querySelector(".news-table-scroll table caption")?.innerText==="Evidence table"&&document.querySelector(".news-table-scroll th")?.getAttribute("scope")==="col"`),"rich lists and semantic table survive sanitizer");
  check(await evaluate(`!document.querySelector(".news-detail-content script,.news-detail-content [onerror],.news-detail-content [onclick],.news-detail-content [href^='javascript:']") && !window.articleAttack && document.querySelector(".news-detail-content a[href^='https://example.test/long']")?.getAttribute("rel")==="noopener noreferrer"`),"unsafe markup removed while safe long link retained");
  check(await evaluate(`!document.querySelector("#related-articles-title").closest("section").querySelector('a[href="/news/synthetic-rich-article"]')`),"related cards exclude current article");
  await waitFor(()=>evaluate('document.querySelector("article figure img")?.naturalWidth===960'),"lead test cover loaded");
  await screenshot("issue-10-rich-desktop");
  await setViewport(360,800);
  await delay(250);
  check(await evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth'),"rich article has no page overflow at 360px");
  check(await evaluate(`(() => {const body=document.querySelector(".news-detail-content"), width=body.clientWidth, image=body.querySelector("img"), table=body.querySelector(".news-table-scroll"), link=body.querySelector("a[href^=https]");return image.getBoundingClientRect().width<=width+1&&link.getBoundingClientRect().width<=width+1&&table.clientWidth<=width+1&&table.scrollWidth>table.clientWidth&&table.tabIndex===0&&getComputedStyle(table).overflowX==="auto";})()`),"body image/link constrained; wide table scrolls independently and accepts keyboard focus");
  await evaluate(`document.querySelector('article header a[href="/section/synthetic-section"]').focus()`);
  check(await evaluate(`document.activeElement.getAttribute("href")==="/section/synthetic-section"`),"section link keyboard focus");
  await screenshot("issue-10-rich-mobile");
  await evaluate(`document.querySelector(".news-table-scroll").scrollIntoView({block:"center", behavior:"instant"});document.querySelector(".news-table-scroll").focus({preventScroll:true});`);
  check(await evaluate('document.activeElement.classList.contains("news-table-scroll")'),"table scroll region keyboard focus");
  await waitFor(()=>evaluate('(() => {const r=document.querySelector(".news-table-scroll").getBoundingClientRect();return r.top>=0&&r.top<innerHeight&&r.bottom>0;})()'),"focused table visible in viewport");
  await screenshot("issue-10-table-mobile");
  await key("ArrowRight",39);
  await waitFor(()=>evaluate('document.querySelector(".news-table-scroll").scrollLeft>0'),"keyboard scrolls table");
  check(true,"keyboard horizontal scroll exposes offscreen columns");
  await navigate("/news/synthetic-related-outage-article");
  await waitFor(()=>evaluate('document.querySelector("#article-headline")?.innerText==="Synthetic article with unavailable related stories"'),"related API outage article");
  await delay(200);
  check(await evaluate(`document.querySelector(".news-detail-content")?.innerText.includes("Body survives optional related outage.")&&document.querySelector("#related-articles-title").closest("section").querySelector('[data-reader-state="unavailable"]')&&!document.querySelector("article figure")&&!document.querySelector("article header").innerText.includes("Oleh NMDC Feed")`),"failed optional related query does not blank article or invent author/cover");
  await navigate("/news/synthetic-related-empty-article");
  await waitFor(()=>evaluate('document.querySelector("#article-headline")?.innerText==="Synthetic article with no related stories"'),"no related items");
  await delay(200);
  check(await evaluate(`document.querySelector("#related-articles-title").closest("section").querySelector('[data-reader-state="empty"]')&&document.querySelector(".news-detail-content")?.innerText.includes("No optional related stories.")`),"empty related state shown without inventing content");
  await navigate("/news/synthetic-section-story-01");
  await waitFor(()=>evaluate('!!document.querySelector("#related-articles-title")'),"related list includes current source row");
  check(await evaluate(`[...document.querySelectorAll("#related-articles-title ~ div article a,section[aria-labelledby=related-articles-title] article a")].every(a=>a.getAttribute("href")!=="/news/synthetic-section-story-01")`),"related list excludes current story when it appears in API feed");
}

async function verifyBoundedExcerptsBrowser() {
  await setViewport(390,844);
  await navigate("/news?q=Excerpt75");
  await waitFor(()=>evaluate('document.querySelector("#news-search-results")?.innerText.includes("Excerpt75 legacy")'),"bounded excerpt cards");
  check(await evaluate(`(()=>{const cards=[...document.querySelectorAll("#news-search-results article")];const legacy=cards.find(x=>x.querySelector("h3")?.innerText==="Excerpt75 legacy");const described=cards.find(x=>x.querySelector("h3")?.innerText==="Excerpt75 description");return cards.length===2&&legacy.querySelector("p").innerText.startsWith("Legacy readable fallback")&&legacy.querySelector("p").innerText.length<=320&&described.querySelector("p").innerText==="Visible bounded description."&&!document.querySelector("#news-search-results").innerText.includes("FULL_BODY_ONLY");})()`),"actual archive cards show bounded plain excerpt, not full body");
  await navigate("/section/synthetic-sibling-section");
  await waitFor(()=>evaluate('document.querySelector("#section-stories")?.innerText.includes("Excerpt75 legacy")'),"bounded section cards");
  check(await evaluate(`(()=>{const x=[...document.querySelectorAll("#section-stories article")].find(a=>a.querySelector("h3")?.innerText==="Excerpt75 legacy");return x?.querySelector("p")?.innerText.startsWith("Legacy readable fallback")&&!x.innerText.includes("FULL_BODY_ONLY");})()`),"section card uses persisted excerpt");
  await navigate("/news/synthetic-excerpt75-legacy");
  await waitFor(()=>evaluate('document.querySelector(".news-detail-content")?.innerText.includes("FULL_BODY_ONLY_LEGACY")'),"full legacy detail body");
  await waitFor(()=>evaluate('document.querySelector("section[aria-labelledby=related-articles-title]")?.innerText.includes("Excerpt75 description")'),"related description card");
  check(await evaluate('document.querySelector("section[aria-labelledby=related-articles-title]").innerText.includes("Visible bounded description.")&&!document.querySelector("section[aria-labelledby=related-articles-title]").innerText.includes("FULL_BODY_ONLY_SUMMARY")'),"related cards use excerpt while detail retains full body");
  await navigate("/news/synthetic-excerpt75-summary");
  await waitFor(()=>evaluate('document.querySelector(".news-detail-content")?.innerText.includes("FULL_BODY_ONLY_SUMMARY")'),"full description article");
  check(true,"both full detail bodies remain readable");
  await navigate("/");
  await waitFor(()=>evaluate('document.body.innerText.includes("Excerpt75 description")'),"homepage latest bounded card");
  check(await evaluate('document.body.innerText.includes("Visible bounded description.")&&!document.body.innerText.includes("FULL_BODY_ONLY")'),"homepage card respects excerpt");
  console.log("Bounded excerpt browser verification complete.");
}

async function verifyEditorialUiBrowser() {
  await cdp("Network.setBlockedURLs", { urls: ["https://*"] });
  for (const [width, height] of [[320, 780], [390, 844], [768, 1024], [1440, 900]]) {
    await setViewport(width, height);
    await navigate("/");
    await waitFor(() => evaluate('!!document.querySelector("#lead-story-title a") && document.querySelectorAll("#news article").length===3'), "editorial lead and latest");
    await waitFor(() => evaluate('document.querySelector("main article img")?.naturalWidth>0'), "synthetic thumbnail");
    check(await evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth'), "homepage fits "+width);
    check(await evaluate(`document.querySelectorAll("article[aria-labelledby=lead-story-title] button[aria-label^='Bagikan:'], #news article button[aria-label^='Bagikan:']").length===4`), "one share per published story "+width);
    check(await evaluate(`[...document.querySelectorAll("article[aria-labelledby=lead-story-title] button[aria-label^='Bagikan:'], #news article button[aria-label^='Bagikan:']")].every(b=>b.getBoundingClientRect().width>=44&&b.getBoundingClientRect().height>=44)`), "44px thumbnail actions "+width);
    check(await evaluate('document.querySelector("#news article:last-child").textContent.includes("Gambar belum tersedia")'), "missing-thumbnail fallback "+width);
    await screenshot("editorial-home-"+width);
  }
  await setViewport(390, 844);
  await navigate("/");
  const label = 'button[aria-label="Bagikan: Synthetic homepage lead"]';
  await evaluate(`(() => {
    window.shared = [];
    Object.defineProperty(navigator, "share", { configurable: true, value: async p=>window.shared.push(p) });
    document.querySelector(${JSON.stringify(label)}).click();
  })()`);
  await waitFor(() => evaluate("window.shared.length===1"), "lead native share invoked");
  check(await evaluate("window.shared[0].url")===baseUrl+"/news/synthetic-homepage-lead", "thumbnail shares canonical article URL");
  await evaluate(`(() => {
    Object.defineProperty(navigator,"share",{configurable:true,value:undefined});
    Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async()=>{throw Error("denied")}}});
    document.querySelector(${JSON.stringify(label)}).click();
  })()`);
  await waitFor(()=>evaluate('!!document.querySelector("main article input[readonly]")'),"manual thumbnail share");
  check(await evaluate('document.querySelector("main article input[readonly]").value')===baseUrl+"/news/synthetic-homepage-lead","card manual share canonical URL");
  check(await evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth'),"manual share fits phone");
  await navigate("/");
  // Exercise the replacement masthead search entry and real archive search input.
  await evaluate(`document.querySelector('header a[aria-label="Cari berita"]').click()`);
  await waitFor(()=>evaluate('location.pathname==="/news" && !!document.querySelector("input[data-search-ready=true]")'),"masthead search opens ready archive");
  await evaluate('document.querySelector("input[name=q]").focus()');
  await cdp("Input.insertText", { text: "Synthetic" });
  await waitFor(()=>evaluate('location.pathname==="/news"&&new URLSearchParams(location.search).get("q")==="Synthetic"'),"homepage search navigates");
  await waitFor(()=>evaluate('!!document.querySelector("#news-search-results article")'),"archive search results");
  check(await evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth'),"archive fits phone");
  await screenshot("editorial-archive-390");
  await setViewport(1440,900);
  await screenshot("editorial-archive-1440");
  await setViewport(390,844);
  await navigate("/news/synthetic-homepage-lead");
  check(await evaluate(`!!document.querySelector("button[aria-label='Bagikan artikel']")`),"article preserves share action");
  check(await evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth'),"article fits phone");
  await screenshot("editorial-article-390");
  await setViewport(1440,900);
  await screenshot("editorial-article-1440");
  check(!pageExceptions.some(e=>e.source==="runtime"),"no uncaught browser errors");
}

async function verifyArticleShareBrowser() {
  const button = 'article button[aria-label="Bagikan artikel"]';
  const canonical = new URL("/news/synthetic-homepage-lead", baseUrl).href;
  const expectPayload = { title: "Synthetic homepage lead", url: canonical };
  const status = 'article [role="status"]';
  const field = 'article input[readonly]';
  const ready = async () => {
    await waitFor(() => evaluate(`Boolean(document.querySelector('${button}')) && document.querySelector("#article-headline")?.innerText === "Synthetic homepage lead"`), "article share control");
  };
  const stub = async (share, copy) => evaluate(`(() => {
    window.shareCalls = []; window.copyCalls = [];
    Object.defineProperty(navigator, "share", { configurable: true, value: ${share} });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: ${copy} });
  })()`);
  const native = 'async payload => { window.shareCalls.push(payload); }';
  const clipboard = '{ writeText: async url => { window.copyCalls.push(url); } }';
  // Chromium activates native buttons on Enter's keypress; CDP must supply text as well.
  const pressEnter = async () => {
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r", unmodifiedText: "\r" });
    await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  };
  const activate = async () => {
    await evaluate(`document.querySelector('${button}').focus()`);
    await pressEnter();
  };
  const settled = () => waitFor(() => evaluate(`document.querySelector('${button}')?.getAttribute("aria-busy")==="false"`), "share action settled");

  await setViewport(1440, 900);
  await navigate("/news/8101?utm_source=synthetic-preview&preview=true");
  await ready();
  check(await evaluate('document.querySelector("link[rel=canonical]").href') === canonical, "historic ID resolves to slug canonical metadata");
  await stub('payload => { window.shareCalls.push(payload); return new Promise(resolve => { window.finishShare = resolve; }); }', clipboard);
  await evaluate(`document.querySelector('nav[aria-label="Jejak halaman"] a[href="/news"]').focus()`);
  let focused = false;
  for (let i = 0; i < 8 && !focused; i++) {
    await key("Tab", 9);
    focused = await evaluate(`document.activeElement === document.querySelector('${button}')`);
  }
  check(focused, "Tab reaches labelled share button");
  await pressEnter();
  await waitFor(() => evaluate("window.shareCalls.length===1"), "native share invoked via keyboard");
  check(JSON.stringify(await evaluate("window.shareCalls[0]")) === JSON.stringify(expectPayload), "native share receives title and server canonical URL without query");
  check(await evaluate(`document.querySelector('${button}').getAttribute("aria-busy")==="true"`), "pending share announces busy state");
  await pressEnter();
  check(await evaluate("window.shareCalls.length===1"), "duplicate activation while native share pending is ignored");
  await evaluate("window.finishShare()");
  await settled();
  check(await evaluate(`window.copyCalls.length===0 && !document.querySelector('${status}').textContent && !document.querySelector('${field}')`), "successful native share does not claim copy or fallback");

  await navigate("/news/synthetic-homepage-lead?utm_medium=preview");
  await ready();
  await stub('async payload => { window.shareCalls.push(payload); throw new DOMException("Cancelled","AbortError"); }', clipboard);
  await activate();
  await waitFor(() => evaluate("window.shareCalls.length===1"), "cancelled share invoked");
  await settled();
  check(await evaluate(`window.copyCalls.length===0 && !document.querySelector('${status}').textContent && !document.querySelector('${field}')`), "native cancellation is silent and does not copy");
  await stub('async payload => { window.shareCalls.push(payload); throw new Error("Unavailable"); }', clipboard);
  await activate();
  await waitFor(() => evaluate("window.copyCalls.length===1"), "failed native share falls back to clipboard");
  await settled();
  check(await evaluate("window.copyCalls[0]") === canonical, "non-cancellation error copies only the canonical URL");
  check(await evaluate(`document.querySelector('${status}').textContent`) === "Tautan artikel disalin.", "copy success announced in status live region");

  // A different loopback origin simulates a preview deployment without touching a real site.
  const preview = new URL(baseUrl); preview.hostname = "localhost";
  await cdp("Page.navigate", { url: `${preview.origin}/news/synthetic-homepage-lead?preview=true` });
  await waitFor(() => evaluate(`location.origin === ${JSON.stringify(preview.origin)} && document.readyState === "complete"`), "alternate preview origin");
  await ready();
  await stub("undefined", clipboard);
  await activate();
  await waitFor(() => evaluate("window.copyCalls.length===1"), "unsupported share uses clipboard");
  await settled();
  check(await evaluate("window.copyCalls[0]") === canonical, "alternate preview host never appears in shared URL");
  check(await evaluate(`document.querySelector('${status}').textContent`) === "Tautan artikel disalin.", "clipboard-only share announces successful copy");

  await setViewport(360, 800);
  await stub("undefined", '{ writeText: async url => { window.copyCalls.push(url); throw new DOMException("Denied","NotAllowedError"); } }');
  await activate();
  await waitFor(() => evaluate(`!!document.querySelector('${field}')`), "manual fallback displayed");
  await settled();
  check(await evaluate(`document.querySelector('${field}').value`) === canonical, "denied clipboard reveals exact canonical link");
  check(await evaluate(`document.querySelector('${status}').textContent`) === "Salin tautan secara manual di bawah.", "manual instructions announced without false copy success");
  await key("Tab",9);
  check(await evaluate(`document.activeElement===document.querySelector('${field}') && document.activeElement.selectionStart===0 && document.activeElement.selectionEnd===document.activeElement.value.length`), "Tab reaches and selects readonly fallback URL");
  check(await evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth'), "manual link and share control fit at 360px");
  await screenshot("issue-11-manual-mobile");

  await stub("undefined", "undefined");
  await activate();
  await waitFor(() => evaluate(`!!document.querySelector('${field}')`), "missing clipboard also provides manual link");
  await settled();
  check(await evaluate(`document.querySelector('${field}').value`) === canonical, "missing clipboard API handled safely");
  await stub(native, clipboard);
  await activate();
  await waitFor(() => evaluate("window.shareCalls.length===1"), "share works after manual fallback");
  await settled();
  check(await evaluate(`!document.querySelector('${field}') && !document.querySelector('${status}').textContent`), "subsequent native share clears stale fallback and status");
  check(JSON.stringify(await evaluate("window.shareCalls[0]")) === JSON.stringify(expectPayload), "slug and historic ID share the identical canonical payload");
  await setViewport(1440,900);
  await screenshot("issue-11-share-desktop");
}

async function verifyLegacyRouteMatrix() {
  const enabled = process.env.NEXT_PUBLIC_TEST_SHOW_PRODUCTS === "1";
  const request = path => fetch(baseUrl + path, { redirect:"manual", signal:AbortSignal.timeout(55000) });
  const response = async (path,status) => {
    const res=await request(path);
    check(res.status===status, `${path} returns HTTP ${status}`);
    check(!res.headers.has("location"), `${path} has no unexpected redirect`);
    return res.text();
  };
  const canonical = html => html.match(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1];
  for (const [oldPath,target,status,headline] of [
    ["/our-impact","/about",308,"About NMDC Feed"],
    ["/science-quality","/about/editorial",308,"Editorial standards"],
    ["/about/dexa-nigeria","/about",307,"About NMDC Feed"],
    ["/about/dexa-international","/about/editorial",307,"Editorial standards"],
  ]) {
    const res=await request(oldPath);
    const location=res.headers.get("location");
    check(res.status===status && location && new URL(location,baseUrl).href===baseUrl+target,`${oldPath} direct ${status} to ${target}`);
    const html=await response(target,200);
    check(html.includes(headline)&&canonical(html)===baseUrl+target,`${oldPath} ends at canonical destination without redirect loop`);
  }
  const about=await response("/about",200);
  const editorial=await response("/about/editorial",200);
  check(about.includes("Reader feedback")&&about.includes("make published information accessible"),"purpose content consolidated on About");
  check(editorial.includes("Responsible information")&&editorial.includes("Corrections and updates")&&editorial.includes("Reach the newsroom")&&editorial.includes("Sourcing and accuracy"),"standards and safe legacy information consolidated on Editorial");
  const oldLink=/(?:href="\/our-impact"|href="\/science-quality(?:[#?"]))/;
  check(!oldLink.test(about)&&!oldLink.test(editorial),"destination navigation/footer omit obsolete links");
  const nmd=await response("/nmd-access",200);
  check(nmd.includes("Professional access has been retired.")&&nmd.includes("/auth/login")&&nmd.includes("noindex"),"retired NMD direct URL is nonindexed and preserves sign-in");
  const registerPath="/auth/register?next="+encodeURIComponent("/dashboard/news?page=2");
  const registration=await request(registerPath);
  const location=registration.headers.get("location");
  const target=new URL(location??"/",baseUrl);
  check(registration.status===307&&target.pathname==="/auth/login"&&target.searchParams.get("mode")==="register"&&target.searchParams.get("next")==="/dashboard/news?page=2","legacy registration keeps mode and exact dashboard return path");
  await response(target.pathname+target.search,200);
  for (const path of ["/auth/login?next=%2Fdashboard%2Fnews","/auth/forgot-password","/auth/verify-email?token=synthetic-invalid","/auth/reset-password?token=synthetic-invalid","/auth/accept-invitation?token=synthetic-invalid"]) {
    await response(path,200);
  }
  await response("/synthetic-no-replacement-route",404); // no unapproved retirement

  const list=await response("/products",enabled?200:404);
  const detail=await response("/products/9701",enabled?200:404);
  const external=await response("/products/9702",enabled?200:404);
  await response("/products/999999",404);
  const sitemap=await response("/sitemap.xml",200);
  const locs=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]).pathname);
  check(!locs.some(p=>["/our-impact","/science-quality","/about/dexa-nigeria","/about/dexa-international"].includes(p)),"XML excludes redirected aliases");
  check(locs.includes("/about")&&locs.includes("/about/editorial"),"XML retains approved destinations");
  if (enabled) {
    check(list.includes("Synthetic internal catalog item")&&detail.includes("Synthetic internal catalog item")&&external.includes("Synthetic external catalog item"),"both enabled bookmarked product types render fixture content");
    check(canonical(detail)===baseUrl+"/products/9701"&&canonical(external)===baseUrl+"/products/9702","enabled product detail canonicals remain own URLs");
    check([detail,external].every(html=>html.includes("Synthetic general product description")&&!/ATC Classification|Dosage form not specified|Consult Your Doctor/.test(html)),"general detail and metadata contain description and no clinical fallback");
    check(!oldLink.test(detail)&&!oldLink.test(external)&&external.includes('href="/products"'),"external product breadcrumb and Back to Products no longer link retired page or fragment");
    check(locs.includes("/products")&&locs.includes("/products/9701")&&locs.includes("/products/9702"),"enabled catalog routes appear in XML");
  } else {
    check(![list,detail,external].some(html=>html.includes("Synthetic internal catalog item")||html.includes("Synthetic external catalog item")),"hidden bookmarked product pages do not leak fixture contents");
    check(!locs.some(p=>p.startsWith("/products")),"hidden catalog absent from XML");
    const stats=await (await fetch(apiOrigin+"/__smoke-stats")).json();
    check(stats.productRequests===0,"hidden listing, detail, static generation and XML made zero catalog API requests");
  }
}

async function verifyLegacyRouteBrowser() {
  const enabled=process.env.NEXT_PUBLIC_TEST_SHOW_PRODUCTS === "1";
  await setViewport(1440,900);
  await navigate("/our-impact");
  await waitFor(()=>evaluate('location.pathname==="/about"&&document.querySelector("main h1")?.textContent.includes("About NMDC Feed")'),"legacy About terminal document");
  check(await evaluate(`document.querySelector('link[rel=canonical]').href===${JSON.stringify(baseUrl+"/about")}`),"browser follows permanent About redirect");
  await navigate("/science-quality");
  await waitFor(()=>evaluate('location.pathname==="/about/editorial"&&document.querySelector("main h1")?.textContent.includes("Editorial standards")'),"legacy Editorial terminal document");
  check(await evaluate(`document.querySelector('link[rel=canonical]').href===${JSON.stringify(baseUrl+"/about/editorial")}`),"browser follows permanent Editorial redirect");
  await screenshot("issue-18-editorial-desktop");
  await setViewport(360,800);
  await delay(250);
  check(await evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth'),"Editorial route fits 360px viewport");
  await evaluate('document.activeElement?.blur()');
  let feedback=false;
  for(let i=0;i<30&&!feedback;i++){await key("Tab",9);feedback=await evaluate(`document.activeElement?.textContent.trim()==="Contact the team"`);}
  check(feedback,"keyboard reaches Editorial contact action");
  await screenshot("issue-18-editorial-mobile");
  await navigate("/auth/verify-email");
  await waitFor(()=>evaluate('document.body.innerText.includes("This verification link is invalid.")'),"verification error");
  check(await evaluate(`[...document.querySelectorAll('main a[href="/auth/login"]')].some(a=>a.textContent.trim().toLowerCase()==="continue to sign in")`),"invalid verification has terminal staff sign-in link");
  await navigate("/auth/reset-password?token=synthetic-invalid");
  await waitFor(()=>evaluate('document.body.innerText.includes("This password reset link is invalid or has expired.")'),"password reset error");
  check(await evaluate('location.search.includes("synthetic-invalid")'),"invalid reset token remains on recovery route with actionable error");
  await navigate("/auth/accept-invitation?token=synthetic-invalid");
  await waitFor(()=>evaluate('document.body.innerText.includes("This invitation link is invalid or has expired.")'),"invitation error");
  check(await evaluate(`[...document.querySelectorAll('main a[href="/auth/login"]')].some(a=>a.textContent.trim().toLowerCase()==="go to sign in")`),"invalid staff invitation has terminal sign-in action");
  await screenshot("issue-18-invitation-mobile");
  await navigate("/");
  // Check visible drawer and desktop separately, not a hidden nav DOM.
  await evaluate(`document.querySelector('button[aria-controls="mobile-primary-navigation"]').click()`);
  await waitFor(()=>evaluate('!!document.querySelector("#mobile-primary-navigation")'),"mobile navigation open");
  check(await evaluate('Array.from(document.querySelectorAll("#mobile-primary-navigation a")).some(a=>new URL(a.href).pathname==="/products")')===enabled,"catalog mobile navigation follows route state");
  check(await evaluate('Array.from(document.querySelectorAll("footer a")).some(a=>new URL(a.href).pathname==="/products")')===enabled,"catalog footer follows route state");
  await key("Escape",27);
  await setViewport(1440,900);
  await delay(200);
  check(await evaluate(`Array.from(document.querySelectorAll('footer a')).some(a=>a.getBoundingClientRect().width>0&&new URL(a.href).pathname==="/products")`)===enabled,"catalog desktop navigation follows route state");
  if (enabled) {
    await navigate("/products/9702");
    await waitFor(()=>evaluate('document.querySelector("h1")?.innerText==="Synthetic external catalog item"'),"enabled external product");
    check(await evaluate('!Array.from(document.querySelectorAll("a")).some(a=>a.getAttribute("href")?.startsWith("/science-quality"))'),"rendered external detail has no obsolete target");
    check(await evaluate('document.body.innerText.includes("Synthetic general product description")&&!/ATC Classification|Dosage form not specified|Consult Your Doctor|Composition|Indication/.test(document.body.innerText)'),"general description renders without medicine-specific headings");
    await screenshot("issue-18-catalog-on");
  } else {
    await navigate("/products/9701");
    check(await evaluate('!document.body.innerText.includes("Synthetic internal catalog item")'),"hidden product browser route shows no fixture data");
    await screenshot("issue-18-catalog-off");
  }
}

async function verifySitemapContract() {
  const enabled = process.env.NEXT_PUBLIC_TEST_SHOW_PRODUCTS === "1";
  const fs = await import("node:fs/promises");
  const getXml = async () => {
    const res = await fetch(baseUrl + "/sitemap.xml", { signal:AbortSignal.timeout(55000) });
    assert.equal(res.status,200);
    const xml=await res.text();
    assert.match(xml,/<urlset\b/);
    const urls=[...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>([\s\S]*?)<\/url>/g)].map(([,url,rest])=>({
      url:url.replace(/&amp;/g,"&"),lastmod:rest.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1],
    }));
    return { xml, urls, paths:urls.map(i=>new URL(i.url).pathname) };
  };
  const refresh = async mode => {
    const change = await fetch(apiOrigin+"/__smoke-sitemap?mode="+mode,{method:"POST"});
    assert.equal(change.status,200);
    const res = await fetch(baseUrl+"/api/revalidate",{
      method:"POST",headers:{"content-type":"application/json","x-revalidate-secret":fixtureRevalidateSecret},
      body:JSON.stringify({tags:["news","products"],paths:["/sitemap.xml"]}),
    });
    assert.equal(res.status,200);
  };
  const getAfter = async predicate => {
    let result;
    try {
      await waitFor(async()=>{result=await getXml();return predicate(result.paths);},"revalidated sitemap fixture collection",55000);
    } catch(error) {
      console.error("SITEMAP_DIAG", {count:result?.paths.length, first:result?.paths.slice(0,5), last:result?.paths.slice(-4), counts:await (await fetch(apiOrigin+"/__smoke-stats")).json()});
      throw error;
    }
    return result;
  };
  const checkCanonical = result => {
    check(result.urls.every(item=>new URL(item.url).origin===baseUrl&&!new URL(item.url).search&&!new URL(item.url).hash),"sitemap only absolute configured-origin canonical URLs");
    check(result.paths.length===new Set(result.paths).size,"no duplicate canonical URLs");
    check(result.paths.every(path=>!/^\/(auth|dashboard|preview|api)(\/|$)/.test(path))&&!result.paths.some(path=>["/our-impact","/science-quality","/about/dexa-nigeria","/about/dexa-international"].includes(path)),"no account/CMS/preview/API/redirect route in sitemap");
    check(["/","/news","/about","/about/editorial","/contact"].every(p=>result.paths.includes(p))&&!result.paths.includes("/nmd-access"),"approved static pages remain discoverable");
  };
  const expectCatalog = result => {
    const paths=result.paths.filter(path=>path.startsWith("/products"));
    check(enabled ? paths.includes("/products")&&paths.includes("/products/9701")&&paths.includes("/products/9702")&&!paths.some(p=>["/products/9791","/products/9792","/products/9793"].includes(p)) : paths.length===0,
      enabled?"only eligible product URLs in enabled sitemap":"hidden product URLs absent from sitemap");
  };
  try {
    const baseline=await getXml();
    checkCanonical(baseline);expectCatalog(baseline);
    const statsBefore=await (await fetch(apiOrigin+"/__smoke-stats")).json();
    const warm=await getXml();
    const statsAfter=await (await fetch(apiOrigin+"/__smoke-stats")).json();
    check(warm.xml===baseline.xml&&["sitemapNewsRequests","sitemapSectionRequests"].every(k=>statsAfter[k]===statsBefore[k]),"warm sitemap XML reuses tagged news and section cache");
    check(enabled ? statsAfter.sitemapProductRequests>statsBefore.sitemapProductRequests : statsAfter.sitemapProductRequests===statsBefore.sitemapProductRequests,"warm sitemap reads eligible products fresh only while enabled");
    check(baseline.paths.includes("/section/synthetic-section")&&!baseline.paths.includes("/section/synthetic-inactive-section")&&!baseline.paths.includes("/section/synthetic-deleted-section"),"active canonical section only");
    await refresh("large");
    const large=await getAfter(paths=>paths.includes("/news/synthetic-sitemap-story-5001")&&paths.includes("/section/synthetic-sitemap-section-102"));
    checkCanonical(large);expectCatalog(large);
    check(large.paths.filter(p=>p.startsWith("/news/synthetic-sitemap-story-")).length===5001,"all 5,001 bulk news URLs included past former cap");
    check(large.paths.filter(p=>p.startsWith("/section/synthetic-sitemap-section-")).length===102,"all 102 active sections included past first page");
    check(["/news/299999","/news/299992","/news/299993"].every(p=>large.paths.includes(p))&&!large.paths.some(p=>["/news/sitemap-private-draft","/news/sitemap-withdrawn","/news/299990","/news/","/section/synthetic-inactive-section","/section/synthetic-deleted-section"].includes(p)),"ID-only and stale numeric/empty slugs use actual story IDs; draft/withdrawn and inactive/deleted sections excluded");
    for(const id of ["299992","299993"]){
      const response=await fetch(baseUrl+"/news/"+id);
      check(response.status===200&&(await response.text()).includes('href="'+baseUrl+'/news/'+id+'"'),"legacy malformed or numeric slug fallback resolves its own ID "+id);
    }
    const corrected=large.urls.find(i=>new URL(i.url).pathname==="/news/synthetic-metadata-correction");
    check(corrected?.lastmod?.startsWith("2026-12-31T10:00:00"),"corrected live story single canonical with updated lastmod");
    const duplicate=large.urls.find(i=>new URL(i.url).pathname==="/news/synthetic-sitemap-story-1");
    check(duplicate?.lastmod?.startsWith("2026-12-31T11:00:00"),"duplicate retains latest modification timestamp");
    const boundary=await fetch(baseUrl+"/news/synthetic-sitemap-story-5001");
    check(boundary.status===200&&(await boundary.text()).includes('href="'+baseUrl+'/news/synthetic-sitemap-story-5001"'),"5,001st advertised article resolves to its canonical page");
    await fs.writeFile(outputDir+"/issue-20-sitemap-5001.xml",large.xml);

    await refresh("news-outage");
    const newsOutage=await getAfter(paths=>!paths.some(p=>p.startsWith("/news/synthetic-sitemap-story-"))&&paths.includes("/section/synthetic-sitemap-section-102"));
    checkCanonical(newsOutage);expectCatalog(newsOutage);
    check(!newsOutage.paths.some(p=>p.startsWith("/news/")),"a failed second page omits incomplete news collection but preserves healthy sections/static");
    await refresh("sections-outage");
    const sectionOutage=await getAfter(paths=>paths.includes("/news/synthetic-sitemap-story-5001")&&!paths.some(p=>p.startsWith("/section/")));
    checkCanonical(sectionOutage);expectCatalog(sectionOutage);
    check(sectionOutage.paths.includes("/news/synthetic-sitemap-story-5001"),"section collection outage preserves complete news");
    if(enabled){
      await refresh("products-outage");
      const productOutage=await getAfter(paths=>paths.includes("/news/synthetic-sitemap-story-5001")&&paths.includes("/section/synthetic-sitemap-section-102")&&!paths.some(p=>p.startsWith("/products/")));
      checkCanonical(productOutage);
      check(productOutage.paths.includes("/products")&&!productOutage.paths.some(p=>p.startsWith("/products/")),"product API outage retains approved listing route and healthy collections without stale detail entries");
    }
    await refresh("capacity");
    const cap=await getAfter(paths=>!paths.some(p=>p.startsWith("/news/"))&&paths.includes("/section/synthetic-sitemap-section-102"));
    checkCanonical(cap);expectCatalog(cap);
    check(!cap.paths.some(p=>p.startsWith("/news/")),"10,001 reported rows trigger measured collection guard, not silent prefix truncation");
  } finally {
    await refresh("normal");
    await getAfter(paths=>paths.includes("/news/synthetic-homepage-lead")&&!paths.includes("/news/synthetic-sitemap-story-5001"));
  }

  const robots=await (await fetch(baseUrl+"/robots.txt")).text();
  check(robots.includes("Sitemap: "+baseUrl+"/sitemap.xml")&&robots.includes("Disallow: /api/")&&robots.includes("Disallow: /dashboard"),"robots points to public sitemap and excludes API/CMS discovery");
  check(!robots.includes("Disallow: /auth"),"auth stays crawlable to see independent noindex response");
  await fs.writeFile(outputDir+"/issue-20-robots.txt",robots);
  for (const path of ["/auth/login","/auth/forgot-password","/auth/register","/auth/accept-invitation?token=synthetic-invalid","/news/synthetic-homepage-lead?preview=true","/news?q=summary","/news?categoryId=9201","/products?q=fixture"]) {
    const r=await fetch(baseUrl+path,{redirect:"manual"});
    check(r.headers.get("x-robots-tag")?.includes("noindex"),"independent noindex header: "+path);
    if(path.startsWith("/auth/")&&r.status===200)check((await r.text()).includes("noindex"),"auth rendered noindex meta: "+path);
  }
  const search=await fetch(baseUrl+"/news?q=summary");
  check((await search.text()).includes("noindex"),"news search noindex meta remains independent of robots");
  const ordinary=await fetch(baseUrl+"/news/synthetic-homepage-lead");
  check(!ordinary.headers.get("x-robots-tag")?.includes("noindex"),"ordinary live article remains indexable");
  if(process.env.DASHBOARD_UPSTREAM_URL===apiOrigin){
    const cms=await fetch(baseUrl+"/dashboard/news");
    const html=await cms.text();
    check(cms.status===200&&cms.headers.get("x-robots-tag")?.includes("noindex")&&/<meta[^>]*name="robots"[^>]*content="noindex, nofollow"/.test(html),"actual CMS rewrite preserves upstream noindex header and dashboard shell meta");
  }
}

const discoveryEvents=[];
async function verifyDiscoveryBrowser(disabled=false) {
  await cdp("Runtime.addBinding",{name:"__nmdcDiscoveryCapture"});
  await cdp("Page.addScriptToEvaluateOnNewDocument",{source:
    'window.__NMDC_DISCOVERY_TEST__={synthetic:true,consent:false,record(event){window.__nmdcDiscoveryCapture(JSON.stringify(event));}};'});
  await setViewport(1440,900);
  await navigate("/news");
  const ready=()=>evaluate('!!document.querySelector("input[name=q][data-search-ready=true]")');
  await waitFor(ready,"hydrated search box");
  const edit=async(value)=>{
    await waitFor(ready,"hydrated search");
    await evaluate('document.querySelector("input[name=q]").focus(); document.querySelector("input[name=q]").select()');
    await cdp("Input.insertText",{text:value});
  };
  const waitSearch=async(q,needle)=>{
    await waitFor(async()=>await evaluate('new URL(location.href).searchParams.get("q")')===q && await evaluate('document.querySelector("main").innerText.includes('+JSON.stringify(needle)+')'),"committed search results");
  };
  const count=(type,source)=>discoveryEvents.filter(e=>e.type===type&&(!source||e.source===source)).length;
  const assertCounts=(searches,empty,opens,label)=>{
    check(count("search_completed")===searches&&count("search_empty")===empty&&count("article_open","search")===opens,label);
  };
  // The synthetic adapter is injected but requires explicit consent.
  await edit("private-consent-off-73");await waitSearch("private-consent-off-73","Tidak ada hasil");
  await delay(200);assertCounts(0,0,0,"no events while consent is absent");
  await evaluate("window.__NMDC_DISCOVERY_TEST__.consent=true");
  await edit("private-empty-health-73");
  assertCounts(0,0,0,"typing alone does not emit a search");
  await waitSearch("private-empty-health-73","Tidak ada hasil");
  if(!disabled)await waitFor(()=>count("search_completed")===1&&count("search_empty")===1,"empty search measured");
  await edit("sum");
  await edit("summary"); // two input edits before one committed result
  await waitFor(async()=>await evaluate('new URL(location.href).searchParams.get("q")==="summary" && document.querySelectorAll("#news-search-results article").length>=2'),"successful search has two results");
  if(!disabled)await waitFor(()=>count("search_completed")===2,"successful search measured");
  const expected=disabled?0:2;
  assertCounts(expected,disabled?0:1,0,"two committed searches, only one empty");
  await screenshot(disabled?"discovery-disabled":"discovery-results");

  const directSearch=await fetch(baseUrl+"/news?q=summary");
  check(directSearch.ok,"direct search HTTP route remains functional");
  assertCounts(expected,disabled?0:1,0,"direct SSR/API request does not emit browser analytics");
  const firstPageLinks=await evaluate('Array.from(document.querySelectorAll("#news-search-results article a"),a=>a.getAttribute("href"))');
  // Pagination and Back do not create a new search.
  await evaluate('document.querySelector(\'[aria-label="News pagination"] a[aria-label="Berikutnya page"]\').click()');
  await waitFor(()=>evaluate('new URL(location.href).searchParams.get("page")==="2"'),"page two");
  await evaluate("history.back()");
  await waitFor(async()=>await evaluate('new URL(location.href).searchParams.get("page")===null')&&JSON.stringify(await evaluate('Array.from(document.querySelectorAll("#news-search-results article a"),a=>a.getAttribute("href"))'))===JSON.stringify(firstPageLinks),"Back to first page");
  await delay(200);assertCounts(expected,disabled?0:1,0,"pagination and Back add no search events");
  const links=await evaluate('Array.from(document.querySelectorAll("#news-search-results article a"),a=>a.getAttribute("href"))');
  assert.ok(links.length>=2 && links[0]!==links[1]);
  async function open(index){
    await evaluate('document.querySelectorAll("#news-search-results article a")['+index+'].click()');
    await waitFor(async()=>await evaluate("location.pathname")===links[index]&&await evaluate('!!document.querySelector("#article-headline")'),"live article opened");
    await delay(150);
  }
  await open(0);
  if(!disabled)await waitFor(()=>count("article_open","search")===1,"first search result credited");
  await evaluate("history.back()");
  await waitFor(()=>evaluate('location.pathname==="/news" && new URL(location.href).searchParams.get("q")==="summary" && document.querySelectorAll("#news-search-results article").length>=2'),"Back restores search results");
  await open(1);
  assertCounts(expected,disabled?0:1,disabled?0:1,"two result opens count at most one search with an open");
  await cdp("Page.reload",{ignoreCache:true});
  await waitFor(()=>evaluate('document.readyState==="complete" && !!document.querySelector("#article-headline")'),"reloaded article");
  await delay(200);assertCounts(expected,disabled?0:1,disabled?0:1,"reload and direct article render add no open");

  // Other referral sources are distinct and only count a completed live article.
  await navigate("/section/synthetic-section");
  await evaluate("window.__NMDC_DISCOVERY_TEST__.consent=true");
  await evaluate('document.querySelector("#section-stories a").click()');
  await waitFor(()=>evaluate('location.pathname.startsWith("/news/") && !!document.querySelector("#article-headline")'),"section article opened");
  if(!disabled)await waitFor(()=>count("article_open","section")===1,"section referral measured");
  await navigate("/");
  await evaluate("window.__NMDC_DISCOVERY_TEST__.consent=true");
  await evaluate('document.querySelector("#lead-story-title a").click()');
  await waitFor(()=>evaluate('location.pathname==="/news/synthetic-homepage-lead" && !!document.querySelector("#article-headline")'),"lead article opened");
  if(!disabled)await waitFor(()=>count("article_open","homepage_lead")===1,"lead referral measured");
  check(count("article_open","section")===(disabled?0:1)&&count("article_open","homepage_lead")===(disabled?0:1),"section and lead attribution separated");

  // The actual API outage route is not an empty search.
  await navigate("/news");
  await evaluate("window.__NMDC_DISCOVERY_TEST__.consent=true");
  await edit("synthetic reader outage");
  await waitSearch("synthetic reader outage","Berita sementara tidak tersedia");
  assertCounts(expected,disabled?0:1,disabled?0:1,"API outage is not an empty or completed search");

  // Exclude any signed-in session conservatively; then preview/token URLs.
  await cdp("Network.setCookie",{name:"dx_signed_in",value:"1",url:baseUrl,path:"/"});
  await edit("private-staff-search-73");await waitSearch("private-staff-search-73","Tidak ada hasil");
  assertCounts(expected,disabled?0:1,disabled?0:1,"signed-in/staff traffic excluded");
  await cdp("Network.deleteCookies",{name:"dx_signed_in",url:baseUrl});
  await navigate("/news?preview=1");
  await evaluate("window.__NMDC_DISCOVERY_TEST__.consent=true");
  await edit("private-preview-73");await waitSearch("private-preview-73","Tidak ada hasil");
  assertCounts(expected,disabled?0:1,disabled?0:1,"preview traffic excluded");
  const serialized=JSON.stringify(discoveryEvents);
  check(!/private-|summary|https?:|categoryId|referrer|token|userId|searchId/i.test(serialized),"all captured payloads contain only allowlisted event types and source");
  check(discoveryEvents.every(event=>JSON.stringify(Object.keys(event).sort())===JSON.stringify(event.type==="article_open"?["source","type"]:["type"])),"no identifiers or additional event fields");
  console.log("DISCOVERY_SYNTHETIC_EVENTS",serialized);
}

async function main() {
  app = spawn("pnpm", diagnosticDev ? ["--filter", "public-site", "exec", "next", "dev", "-p", "5175"] : ["--filter", "public-site", "start"], {
    stdio: ["ignore", "inherit", "inherit"],
    env: { ...process.env, REVALIDATE_SECRET: fixtureRevalidateSecret, ...(diagnosticDev ? { NEXT_PUBLIC_PUBLIC_URL: baseUrl } : {}) },
    detached: true,
  });
  chrome = spawn(chromePath, [
    "--headless=new",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${outputDir}/issue-5-chrome-profile${diagnosticDev ? "-dev" : ""}`,
    "about:blank",
  ], { stdio: "inherit", detached: true });

  try {
    console.log(`Waiting for the ${diagnosticDev ? "development" : "production"} app and preinstalled Chrome.`);
    await waitFor(async () => (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).ok, "Chrome DevTools endpoint");
    await waitFor(async () => (await fetch(baseUrl, { signal: AbortSignal.timeout(diagnosticDev ? 55000 : 10000) })).ok, "Next server", diagnosticDev ? 90000 : 60000);
    if (diagnosticDev) {
      for (const [path, title] of [
        ["/news/synthetic-homepage-lead", "Synthetic homepage lead"],
        ["/news/synthetic-latest-three", "Synthetic latest story three"],
      ]) {
        // Warm the development compilation before attaching browser diagnostics.
        const response = await fetch(baseUrl + path, { signal: AbortSignal.timeout(55000) });
        if (!response.ok) throw new Error(`Development article returned HTTP ${response.status}: ${path}`);
        await response.text();
        console.log(`ISSUE6_DEV_BEFORE_HYDRATION ${JSON.stringify(await directNavigationComparison(path, title, true))}`);
        console.log(`ISSUE6_DEV_HYDRATED ${JSON.stringify(await directNavigationComparison(path, title))}`);
      }
      return;
    }
    if (!process.argv.includes("--verify-excerpts-only") && !process.argv.includes("--verify-editorial-ui")) {
    if (process.argv.includes("--verify-sitemap-only")) { await verifySitemapContract(); return; }
    if (!process.argv.includes("--verify-professional-retirement") && !process.argv.includes("--verify-discovery-only") && !process.argv.includes("--verify-discovery-disabled") && !process.argv.includes("--verify-route-map-only") && !process.argv.includes("--verify-contact-only") && !process.argv.includes("--verify-policy-only") && !process.argv.includes("--verify-numeric-slugs-only") && !process.argv.includes("--diagnose-reader-a11y-before") && !process.argv.includes("--verify-reader-a11y")) {
      await verifyArticleMetadata();
      await verifyArticleSeoContract();
      await verifySectionRoutes();
    }
    if (!process.argv.includes("--verify-professional-retirement") && !process.argv.includes("--verify-discovery-only") && !process.argv.includes("--verify-discovery-disabled") && !process.argv.includes("--verify-contact-only") && !process.argv.includes("--verify-policy-only") && !process.argv.includes("--verify-numeric-slugs-only") && !process.argv.includes("--diagnose-reader-a11y-before") && !process.argv.includes("--verify-reader-a11y")) await verifyLegacyRouteMatrix();
    console.log("Creating Chrome page target.");
    }
    const created = await fetch(
      `http://127.0.0.1:${cdpPort}/json/new?${encodeURIComponent(baseUrl + "/about")}`,
      { method: "PUT" },
    );
    assert.equal(created.status, 200, "Chrome must create a page target");
    const target = await created.json();

    socket = new WebSocket(target.webSocketDebuggerUrl);
    await Promise.race([
      new Promise((resolve, reject) => {
        socket.addEventListener("open", resolve, { once: true });
        socket.addEventListener("error", reject, { once: true });
      }),
      delay(10000).then(() => { throw new Error("Timed out opening Chrome DevTools WebSocket"); }),
    ]);
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.method) {
        if(message.method==="Runtime.bindingCalled"&&message.params.name==="__nmdcDiscoveryCapture") discoveryEvents.push(JSON.parse(message.params.payload));
        recordCdpEvent(message);
        return;
      }
      const waiter = pending.get(message.id);
      if (!waiter) return;
      pending.delete(message.id);
      clearTimeout(waiter.timer);
      if (message.error) waiter.reject(new Error(message.error.message));
      else waiter.resolve(message.result ?? {});
    });

    await cdp("Page.enable");
    await cdp("Runtime.enable");
    await cdp("Network.enable");
    await cdp("Log.enable");
    if (process.argv.includes("--verify-discovery-only") || process.argv.includes("--verify-discovery-disabled")) {
      const disabled=process.argv.includes("--verify-discovery-disabled");
      await verifyDiscoveryBrowser(disabled);
      if(disabled){await verifyNewsSearchBrowser();check(discoveryEvents.length===0,"normal build stays inert across existing search regression");}
      check(!pageExceptions.some(e=>e.source==="runtime"),"no uncaught browser runtime errors during discovery");
      return;
    }
    if (process.argv.includes("--verify-editorial-ui")) { await verifyEditorialUiBrowser(); return; }
    if (process.argv.includes("--verify-search-only")) { await verifyNewsSearchBrowser(); return; }
    if (process.argv.includes("--diagnose-reader-a11y-before")) { await diagnoseReaderA11yBefore(); return; }
    if (process.argv.includes("--verify-reader-a11y")) { await verifyReaderA11y(); return; }
    if (process.argv.includes("--verify-numeric-slugs-only")) { await verifyNumericSlugBrowser(); return; }
    if (process.argv.includes("--verify-policy-only")) { await verifyPolicyBrowser(); return; }
    if (process.argv.includes("--verify-contact-only")) { await verifyContactBrowser(); return; }
    if (process.argv.includes("--verify-professional-retirement")) {
      await setViewport(390,844);
      await navigate("/nmd-access");
      await waitFor(()=>evaluate('document.body.innerText.includes("Professional access has been retired.")'),"retired direct mobile route");
      check(await evaluate(`document.querySelector('meta[name="robots"]')?.content.includes("noindex") && !document.querySelector('footer a[href="/nmd-access"]')`),"retired professional URL noindex and absent from footer");
      await screenshot("professional-retirement-mobile");
      await navigate("/auth/login?mode=register");
      await waitFor(()=>evaluate('document.body.innerText.includes("Create account") || document.body.innerText.includes("Create Account")'),"public signup still available");
      check(await evaluate('!document.body.innerText.includes("Request professional access") && document.body.innerText.includes("Account access requires approval")'),"registration copy explains approval without professional flow");
      await evaluate('document.cookie="dx_signed_in=1; path=/; SameSite=Lax"');
      await navigate("/auth/login");
      await waitFor(()=>evaluate('document.body.innerText.includes("Your account has no staff dashboard access")'),"public signed-in state");
      check(await evaluate('location.pathname==="/auth/login" && !document.body.innerText.includes("NMD Portal")'),"public identity does not redirect to CMS");
      await screenshot("public-account-no-staff-access");
      await navigate("/");
      await waitFor(()=>evaluate('[...document.querySelectorAll("header button")].some(b=>b.innerText.trim()==="Account")'),"public account navbar");
      check(await evaluate('![...document.querySelectorAll("header button")].some(b=>b.innerText.trim()==="NMDC CMS"||b.innerText.trim()==="NMD Portal")'),"public navbar offers no CMS link");
      await evaluate('document.cookie="dx_signed_in=;path=/;max-age=0"');
      return;
    }
    if (process.argv.includes("--verify-route-map-only")) { await verifyLegacyRouteBrowser(); return; }
    if (process.argv.includes("--verify-article-seo-only")) { await verifyCorrectedArticleBrowser(); return; }
    if (process.argv.includes("--verify-article-share-only")) { await verifyArticleShareBrowser(); return; }
    if (process.argv.includes("--verify-excerpts-only")) { await verifyBoundedExcerptsBrowser(); return; }
    if (process.argv.includes("--verify-article-reading-only")) { await verifyArticleReadingBrowser(); return; }
    await setViewport(1440, 900);
    await navigate("/about");

    const desktop = await evaluate(`(() => {
      const visible = node => Boolean(node?.getBoundingClientRect().width && node?.getBoundingClientRect().height && getComputedStyle(node).visibility !== "hidden");
      const links = selector => [...document.querySelectorAll(selector)].filter(visible).map(a => ({
        label: a.innerText.trim().replace(/\\s+/g, " "),
        path: new URL(a.href).pathname,
      }));
      return {
        legacyHidden: !visible(document.querySelector('header nav[aria-label="Primary navigation"]')),
        mastheadHome: visible(document.querySelector('header a[aria-label="Beranda NMDC Feed"][href="/"]')),
        mastheadSearch: visible(document.querySelector('header a[aria-label="Cari berita"][href="/news"]')),
        rubricNav: visible(document.querySelector('nav[aria-label="Rubrik"]')),
        rubrics: links('nav[aria-label="Rubrik"] a'),
        footer: links('footer a'),
        loginInHeader: [...document.querySelectorAll('header a[href="/auth/login"], header button')].some(node=>visible(node)&&(node.getAttribute("href")==="/auth/login"||/^(Masuk|Sign in)$/i.test(node.innerText.trim()))),
      };
    })()`);
    check(desktop.legacyHidden && desktop.mastheadHome && desktop.mastheadSearch && desktop.rubricNav, "desktop visible masthead and rubric navigation replace legacy menu");
    const expected = [
      ["/", "Beranda"],
      ["/news", "Semua berita"],
      ["/about", "Tentang kami"],
      ["/about/editorial", "Standar editorial"],
      ["/contact", "Kontak"],
      ["/auth/login", "Masuk"],
    ];
    for (const [path, label] of expected) {
      check(desktop.footer.some((link) => link.path === path && link.label === label), `desktop footer link ${label} points to ${path}`);
    }
    check(!desktop.loginInHeader, "anonymous sign-in entry belongs in footer");
    const activeRubrics = (await (await fetch(apiOrigin + "/api/v1/public/news-categories")).json()).data;
    check(desktop.rubrics.some(link=>link.path==="/news"&&link.label==="Semua rubrik"), "rubric navigation links to full archive");
    for (const rubric of activeRubrics) {
      check(desktop.rubrics.some(link=>link.path===`/section/${rubric.slug}`&&link.label===rubric.name), `active rubric is linked: ${rubric.name}`);
    }
    const catalogEnabled = process.env.NEXT_PUBLIC_TEST_SHOW_PRODUCTS === "1";
    check(desktop.footer.some(link=>link.path==="/products"&&link.label==="Produk") === catalogEnabled,
      "visible desktop footer catalog link follows configured visibility");
    await screenshot("issue-5-desktop");

    await setViewport(390, 844);
    await delay(300);
    const beforeOpen = await evaluate(`(() => {
      const button = document.querySelector('button[aria-controls="mobile-primary-navigation"]');
      const nav = document.querySelector("#mobile-primary-navigation");
      return { buttonVisible: getComputedStyle(button).display !== "none", navPresent: Boolean(nav && getComputedStyle(nav).display !== "none") };
    })()`);
    check(beforeOpen.buttonVisible && !beforeOpen.navPresent, "narrow layout shows the closed menu control at 390px");
    await evaluate('document.querySelector(\'button[aria-controls="mobile-primary-navigation"]\').click()');
    check(await evaluate('document.querySelector(\'button[aria-controls="mobile-primary-navigation"]\').getAttribute("aria-expanded")') === "true", "menu opens on click");
    check(await evaluate('getComputedStyle(document.querySelector("#mobile-primary-navigation")).display !== "none"'), "mobile navigation is visible when open");
    for (const [path, label] of expected.filter(([path])=>path!=="/auth/login")) {
      check(await evaluate(`[...document.querySelectorAll("#mobile-primary-navigation a")].some(a=>new URL(a.href).pathname===${JSON.stringify(path)}&&a.innerText.trim()===${JSON.stringify(label)})`), `mobile menu links ${label} to ${path}`);
    }
    check(await evaluate(`[...document.querySelectorAll("footer a")].some(a=>new URL(a.href).pathname==="/auth/login"&&a.innerText.trim()==="Masuk")`),"mobile footer preserves sign-in entry");
    check(await evaluate(`[...document.querySelectorAll("#mobile-primary-navigation a")].some(a=>new URL(a.href).pathname==="/products")`)===catalogEnabled, "mobile menu follows catalog visibility");
    await screenshot("issue-5-mobile-open");

    await evaluate('document.querySelector(\'button[aria-controls="mobile-primary-navigation"]\').focus()');
    let focusedInsideMenu = false;
    for (let i = 0; i < 12 && !focusedInsideMenu; i += 1) {
      await key("Tab", 9);
      focusedInsideMenu = await evaluate('Boolean(document.activeElement.closest("#mobile-primary-navigation"))');
    }
    check(focusedInsideMenu, "Tab reaches a link inside the open mobile menu");
    await key("Escape", 27);
    check(await evaluate('document.querySelector(\'button[aria-controls="mobile-primary-navigation"]\').getAttribute("aria-expanded")') === "false", "Escape closes the mobile menu");
    check(await evaluate('document.activeElement === document.querySelector(\'button[aria-controls="mobile-primary-navigation"]\')'), "Escape returns focus to the menu button");

    await evaluate('document.querySelector(\'button[aria-controls="mobile-primary-navigation"]\').click()');
    await waitFor(async () => (await evaluate('document.querySelector(\'button[aria-controls="mobile-primary-navigation"]\').getAttribute("aria-expanded")')) === "true", "menu to reopen");
    await evaluate('document.querySelector(\'#mobile-primary-navigation a[href="/news"]\').click()');
    await waitFor(async () => (await evaluate("location.pathname")) === "/news", "navigation to synthetic news page");
    await waitFor(async () => (await evaluate('document.querySelector(\'button[aria-controls="mobile-primary-navigation"]\').getAttribute("aria-expanded")')) === "false", "menu to close after navigation");
    check(true, "mobile menu closes after client navigation to /news");

    await setViewport(1440, 900);
    await navigate("/");
    const homepage = await evaluate(`(() => ({
      lead: document.querySelector('#lead-story-title a')?.innerText.trim(),
      leadHref: document.querySelector('#lead-story-title a')?.getAttribute('href'),
      latest: [...document.querySelectorAll('#news article a[href^="/news/"]')]
        .map((anchor) => ({ title: anchor.innerText.trim(), href: anchor.getAttribute('href') })),
      productSection: Boolean(document.querySelector('#products')),
      horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }))()`);
    check(homepage.lead === "Synthetic homepage lead" && homepage.leadHref === "/news/synthetic-homepage-lead", "homepage lead uses the existing slug article route");
    check(homepage.latest.length === 3 && homepage.latest.every((story) => story.href.startsWith("/news/")), "homepage renders three unique latest stories with existing article routes");
    check(new Set([homepage.leadHref, ...homepage.latest.map((story) => story.href)]).size === 4, "lead and latest stories contain no duplicate destination");
    check(homepage.productSection === catalogEnabled, "homepage catalog section follows configured visibility");
    check(!homepage.horizontalOverflow, "desktop homepage has no horizontal overflow");
    await screenshot("issue-6-home-desktop");

    networkDiagnostics.length = 0;
    pageExceptions.length = 0;
    requestsById.clear();
    try {
      await evaluate('document.querySelector(\'#lead-story-title a\').click()');
      await waitFor(async () => (await evaluate("location.pathname")) === "/news/synthetic-homepage-lead", "lead link to open an existing article route");
      await waitFor(async () => await evaluate('document.querySelector("main h1")?.innerText.trim() === "Synthetic homepage lead"'), "lead article content to finish rendering after client navigation");
    } catch (error) {
      await diagnoseArticleNavigationFailure("lead", "/news/synthetic-homepage-lead", error);
    }
    const leadArticleDom = await evaluate(`(() => {
      const main = document.querySelector('main');
      const heading = document.querySelector('article header h1');
      return { mainCount: document.querySelectorAll('main').length, heading: heading?.innerText.trim(), headingInMain: Boolean(main && heading && main.contains(heading)) };
    })()`);
    check(leadArticleDom.mainCount === 1 && leadArticleDom.headingInMain, "lead article has one main landmark containing its heading");
    check(await evaluate('document.querySelector("main h1")?.innerText.trim()') === "Synthetic homepage lead", "lead destination renders the expected article");

    await navigate("/");
    networkDiagnostics.length = 0;
    pageExceptions.length = 0;
    requestsById.clear();
    try {
      await evaluate('document.querySelectorAll(\'#news article a[href^="/news/"]\')[1].click()');
      await waitFor(async () => (await evaluate("location.pathname")) === "/news/synthetic-latest-three", "latest link to open an existing article route");
      await waitFor(async () => await evaluate('document.querySelector("main h1")?.innerText.trim() === "Synthetic latest story three"'), "latest article content to finish rendering after client navigation");
    } catch (error) {
      await diagnoseArticleNavigationFailure("latest", "/news/synthetic-latest-three", error);
    }
    const latestArticleDom = await evaluate(`(() => {
      const main = document.querySelector('main');
      const heading = document.querySelector('article header h1');
      return { mainCount: document.querySelectorAll('main').length, heading: heading?.innerText.trim(), headingInMain: Boolean(main && heading && main.contains(heading)) };
    })()`);
    check(latestArticleDom.mainCount === 1 && latestArticleDom.headingInMain, "latest article has one main landmark containing its heading");
    check(await evaluate('document.querySelector("main h1")?.innerText.trim()') === "Synthetic latest story three", "latest destination renders the expected article");

    for (const [slug, title] of [
      ["synthetic-homepage-lead", "Synthetic homepage lead"],
      ["synthetic-latest-three", "Synthetic latest story three"],
    ]) {
      const cold = await directNavigationComparison(`/news/${slug}`, title);
      const correctHeading = cold.dom?.headings?.some((heading) => heading.tag === "h1" && heading.text === title && heading.visible && heading.inMain);
      const hydrationFailure = cold.exceptions?.some((error) => /Minified React error #(?:418|423)\b|HierarchyRequestError|NotFoundError|Hydration failed/i.test(error.message));
      if (cold.error || cold.dom?.mainCount !== 1 || !correctHeading || hydrationFailure) {
        console.error(`ISSUE6_COLD_LOAD_FAILURE ${JSON.stringify(cold)}`);
      }
      check(!cold.error && cold.dom?.mainCount === 1 && correctHeading && !hydrationFailure, `${slug} renders after independent cold load without hydration failure`);
    }

    await navigate("/");
    await setViewport(390, 844);
    await delay(300);
    check(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), "mobile homepage has no horizontal overflow at 390px");
    check(await evaluate('Boolean(document.querySelector("#lead-story-title a")?.getAttribute("href"))'), "mobile lead remains a link");
    await evaluate("document.activeElement?.blur()");
    let mobileLeadFocused = false;
    for (let i = 0; i < 40 && !mobileLeadFocused; i += 1) {
      await key("Tab", 9);
      mobileLeadFocused = await evaluate("document.activeElement === document.querySelector('#lead-story-title a')");
    }
    check(mobileLeadFocused, "Tab reaches the mobile homepage lead link");
    await screenshot("issue-6-home-mobile");

    const stats = await (await fetch("http://127.0.0.1:8081/__smoke-stats")).json();
    check(stats.feedRequests > 0 && stats.leadRequests > 0, "homepage queried the synthetic lead and feed endpoints");
    check(catalogEnabled ? stats.homepageProductRequests > 0 : stats.homepageProductRequests === 0, "homepage reads products only when catalog enabled");
    await verifySectionBrowser();
    const sectionStats = await (await fetch("http://127.0.0.1:8081/__smoke-stats")).json();
    check(sectionStats.sectionPage2Requests > 0, "page 2 queried the section category ID in the backend fixture");
    await verifyNewsSearchBrowser();
    await verifyArticleReadingBrowser();
    await verifyArticleShareBrowser();
    await verifyCorrectedArticleBrowser();
    await verifyLegacyRouteBrowser();
    await verifySitemapContract();
    console.log("Browser smoke completed using local Chrome and synthetic local API responses.");
  } finally {
    if (socket?.readyState === WebSocket.OPEN) socket.close();
    await stop(chrome);
    await stop(app);
    for (const waiter of pending.values()) clearTimeout(waiter.timer);
  }
}

if (process.argv.includes("--self-test-diagnostics")) {
  assert.equal(localRequestPath("http://127.0.0.1:5173/news/example?token=private"), "/news/example");
  assert.equal(localRequestPath("https://example.com/news/example"), null);
  assert.equal(sanitizedMessage("token=private https://example.com/private"), "token=[redacted] [url]");
  const values = [];
  for (let index = 0; index < 110; index += 1) boundedPush(values, index);
  assert.equal(values.length, 100);
  assert.equal(values[0], 10);
  console.log("Diagnostic sanitizer and bounded buffer self-test passed.");
} else if (process.argv.includes("--verify-section-only")) {
  verifySectionRoutes().catch(error => { console.error(error); process.exitCode = 1; });
} else if (process.argv.includes("--verify-metadata-only")) {
  verifyArticleMetadata().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
} else {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
