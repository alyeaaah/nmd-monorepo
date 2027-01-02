// Actual built dashboard + disposable local PostgreSQL API only.
// Build with VITE_API_URL=http://127.0.0.1:8185 and public/dashboard URL http://127.0.0.1:4185.
// Run with NODE_ENV=test RBAC_TEST_DATABASE=1 DATABASE_URL=<loopback journey23_* DB>,
// CHROME_BIN and RUNNER_TEMP. No live credentials or provider traffic.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { openSync, closeSync } from "node:fs";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

assert.equal(process.env.NODE_ENV, "test");
assert.equal(process.env.RBAC_TEST_DATABASE, "1");
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, "127.0.0.1");
assert.match(db.pathname, /^\/journey23_[a-z0-9_]+$/);
const base = "http://127.0.0.1:4185",
  api = "http://127.0.0.1:8185",
  publicBase = "http://127.0.0.1:5173";
const PIXEL =
  "iVBORw0KGgoAAAANSUhEUgAAAUAAAAC0CAIAAABqhmJGAAADUUlEQVR42u3TMRGAMBQE0TigRQg2cIESnMYAJTUKaPKLcMybWQHZ/Nu2bDuAUJovAAQMQMAABAwIGICAAQgYgIABAQMQMAABAwIGIGAAAgYgYEDAAAQMQMAABAwIGEB4wP26x1iPcwrDDy7Cl+8bAjZovgIWsEHzFbAD8+UrYAfmK2ABGzRfAQvYoPkK2IH58hWwQfMVsIANmq+ABcyXr4AdmK+ABWzQfAUsYIPmK2AH5stXwA7MV8ACNmi+AhawQfMVsAPz5fuVgA2LL9+ir4ANmq+ABWzQfAXswHz5CtiB+QpYwAbNV8ACNmi+AnZgvnwFbNB8BSxgg+YrYAHz5StgB+YrYAEbNF8BC9ig+QrYgfnyFbAD8xWwgA2ar4AFbNB8BezAfPkK2KD5CljABs1XwA7Ml6+AHZivgAVs0HwFLGCD5itgB+bLV8AGzVfAAjZovgIWMF++AnZgvnwFbNB8BSxgg+YrYAfmy1fADsxXwAI2aL4CFrBB8xWwA/PlK2CD5itgARs0XwELmC/f+IANiy/foq+ADZqvgAVs0HwF7MB8+QrYgfkKWMAGzVfAAjZovgJ2YL58BWzQfAUsYIPmK2AB8+UrYAfmK2ABGzRfAQvYoPkK2IH58hWwA/MVsIANmq+ABWzQfAXswHz5Ctig+QpYwAbNV8AOzJevgB2Yr4AFbNB8BSxgg+YrYAfmy1fABs1XwAI2aL4CFjBfvgJ2YL58BWzQfAUsYIPmK2AH5stXwA7MV8ACNmi+AhawQfMVsAPz5Stgg+YrYAEbNF8BC5gv3/iADYsv36KvgA2ar4AFbNB8BezAfPkK2IH5CljABs1XwAI2aL4CdmC+fAVs0HwFLGCD5itgAfPlK2AH5itgARs0XwEL2KD5CtiB+fIVsAPzFbCADZqvgAVs0HwF7MB8+QrYoPkKWMAGzVfADsyXr4AdmK+ABWzQfAUsYIPmK2AH5stXwAbNV8ACNmi+AhYwX74CdmC+fAVs0HwFLGCD5itgB+bLV8AOzFfAAjZovgIWsEHzFbAD8+UrYIPmK2ABGzRfAQuYL9/4gAFMRMCAgAEIGICAAQEDEDAAAQMQMCBgAAIGIGBAwAAEDEDAAAQMCBiAgAEIGICAgZ/wAEc/bRBrmoFfAAAAAElFTkSuQmCC";
const profile = await mkdtemp(join(tmpdir(), "journey23-chrome-"));
const output = process.env.RUNNER_TEMP || "/tmp";
await mkdir(output, { recursive: true });
const app = spawn(
  "pnpm",
  [
    "--filter",
    "internal-dashboard",
    "preview",
    "--host",
    "127.0.0.1",
    "--port",
    "4185",
  ],
  { stdio: "ignore", detached: true },
);
const backend = spawn(
  "pnpm",
  [
    "--filter",
    "backend-api",
    "exec",
    "node",
    "--import",
    "tsx",
    "tests/reporter-reader-journey-fixture.ts",
  ],
  { stdio: ["ignore", "inherit", "inherit"], detached: true },
);
// Deny-only browser transport; no forwarding, resolving or upstream socket.
// All three approved HTTP fixture origins bypass explicitly, not all loopback.
const denied = new Map();
function countDenied(method, target) {
  const key = method + " " + target;
  denied.set(key, (denied.get(key) ?? 0) + 1);
}
const denyProxy = createServer((req, res) => {
  countDenied(req.method, req.url);
  res.writeHead(403, { "Content-Type": "text/plain", Connection: "close" });
  res.end("Fixture proxy denied upstream request");
});
denyProxy.on("connect", (req, socket) => {
  countDenied("CONNECT", req.url);
  socket.end(
    "HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n",
  );
});
denyProxy.on("upgrade", (req, socket) => {
  countDenied("UPGRADE", req.url);
  socket.destroy();
});
denyProxy.on("clientError", (_, socket) => socket.destroy());
async function bindLocal(server) {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return server.address().port;
}
const proxyPort = await bindLocal(denyProxy);
let canaryHits = 0;
const canary = createServer((req, res) => {
  canaryHits++;
  res.end("unexpected bypass");
});
const canaryPort = await bindLocal(canary);
const proxyBypassList = "<-loopback>;" + [api, base, publicBase].join(";");
const chrome = spawn(
  process.env.CHROME_BIN || "/usr/bin/google-chrome-stable",
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    "--disable-quic",
    "--disable-background-networking",
    "--dns-prefetch-disable",
    "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
    "--proxy-server=http://127.0.0.1:" + proxyPort,
    "--proxy-bypass-list=" + proxyBypassList,
    "--remote-debugging-port=9293",
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: "ignore", detached: true },
);
let ws,
  seq = 0,
  publicApp,
  publicBuild,
  cleaned = false;
const lifecycle = [];
const record = (event, fields = {}) =>
  lifecycle.push({
    sequence: lifecycle.length + 1,
    at: Date.now(),
    event,
    ...fields,
  });
const routeClass = (u) => {
  if (typeof u !== "string") return undefined;
  if (u.startsWith(api + "/")) return "api";
  if (u.startsWith(base + "/")) return "cms";
  if (u.startsWith(publicBase + "/")) return "public";
  if (u.startsWith("https://assets.fixture.invalid/")) return "fixture-asset";
  return "blocked-outbound";
};
const pending = new Map(),
  exceptions = [],
  unexpectedDialogs = [],
  protocolErrors = [],
  canceledRequests = new Set();
const check = (value, label) => {
  assert.ok(value, label);
  console.log("PASS " + label);
};
async function until(fn, label, ms = 30000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if (await fn()) return;
    } catch {}
    await sleep(100);
  }
  throw Error("Timeout: " + label);
}
function cdp(method, params = {}, sessionId) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(Error(method + " timeout"));
    }, 15000);
    pending.set(id, { resolve, reject, timer });
    ws.send(
      JSON.stringify({
        id,
        method,
        params,
        ...(sessionId ? { sessionId } : {}),
      }),
    );
  });
}
async function evaluate(session, expression) {
  const result = await cdp(
    "Runtime.evaluate",
    { expression, returnByValue: true, awaitPromise: true },
    session,
  );
  if (result.exceptionDetails)
    throw Error(
      result.exceptionDetails.exception?.description ||
        result.exceptionDetails.text,
    );
  return result.result.value;
}
async function request(path, method = "GET", data, cookie) {
  const response = await fetch(api + path, {
    method,
    headers: {
      Origin: base,
      ...(data ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  return {
    status: response.status,
    body: await response.json(),
    cookies: response.headers.getSetCookie(),
  };
}
const state = async () => (await request("/__journey23")).body;
async function login(credentials) {
  const result = await request("/api/v1/auth/login", "POST", credentials);
  assert.equal(result.status, 200, "synthetic login");
  const cookies = result.cookies.map((cookie) => cookie.split(";")[0]);
  assert.ok(cookies.some((cookie) => cookie.startsWith("dx_session=")));
  return cookies;
}
async function openSession(cookies, width = 1400, height = 950) {
  const { browserContextId } = await cdp("Target.createBrowserContext");
  const { targetId } = await cdp("Target.createTarget", {
    url: "about:blank",
    browserContextId,
  });
  const { sessionId } = await cdp("Target.attachToTarget", {
    targetId,
    flatten: true,
  });
  await cdp("Page.enable", {}, sessionId);
  await cdp("Runtime.enable", {}, sessionId);
  await cdp("Network.enable", {}, sessionId);
  await cdp(
    "Emulation.setDeviceMetricsOverride",
    { width, height, deviceScaleFactor: 1, mobile: false },
    sessionId,
  );
  // The deny-only proxy confines ordinary browser requests. Only the synthetic
  // fixture image is intercepted; no CDP continue of ordinary navigation/XHR.
  await cdp(
    "Fetch.enable",
    { patterns: [{ urlPattern: "https://assets.fixture.invalid/*" }] },
    sessionId,
  );

  for (const cookie of cookies) {
    const split = cookie.indexOf("=");
    await cdp(
      "Network.setCookie",
      {
        name: cookie.slice(0, split),
        value: cookie.slice(split + 1),
        url: base,
        path: "/",
        httpOnly: cookie.startsWith("dx_session="),
        sameSite: "Lax",
      },
      sessionId,
    );
  }
  return sessionId;
}
const has = (s, value) =>
  evaluate(
    s,
    `(document.body?.innerText?.includes(${JSON.stringify(value)})??false)`,
  );
const title = (s) =>
  evaluate(s, "document.querySelector('input[aria-label=\"Title\"]')?.value");
const meta = (s) =>
  evaluate(
    s,
    "document.querySelector('textarea[aria-label=\"Meta Description\"]')?.value",
  );
const content = (s) =>
  evaluate(s, 'document.querySelector(".ql-editor")?.innerText');
const button = (text) =>
  `[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===${JSON.stringify(text)})`;
const enabled = (s, text) =>
  evaluate(s, `(()=>{const b=${button(text)};return !!b&&!b.disabled})()`);
async function click(s, text, times = 1) {
  await evaluate(
    s,
    `(()=>{const b=${button(text)};if(!b||b.disabled)throw Error("button unavailable: "+${JSON.stringify(text)});for(let i=0;i<${times};i++)b.click()})()`,
  );
}
async function field(s, label, value) {
  await evaluate(
    s,
    `(()=>{const el=document.querySelector('[aria-label='+JSON.stringify(${JSON.stringify(label)})+']');if(!el)throw Error("field missing");const setter=Object.getOwnPropertyDescriptor(el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,"value").set;setter.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event("input",{bubbles:true}));})()`,
  );
}
async function key(s, key, virtual) {
  await cdp(
    "Input.dispatchKeyEvent",
    {
      type: "keyDown",
      key,
      code: key,
      windowsVirtualKeyCode: virtual,
      ...(key === "Enter" ? { text: "\r", unmodifiedText: "\r" } : {}),
    },
    s,
  );
  await cdp(
    "Input.dispatchKeyEvent",
    { type: "keyUp", key, code: key, windowsVirtualKeyCode: virtual },
    s,
  );
}
async function navigate(s, url) {
  const r = await cdp("Page.navigate", { url }, s);
  assert.ok(!r.errorText, "local browser navigation");
  await until(
    () =>
      evaluate(
        s,
        `location.pathname===${JSON.stringify(new URL(url).pathname)}&&document.readyState==="complete"`,
      ),
    "local page opened",
  );
}
async function edit(s, id) {
  await navigate(s, base + "/dashboard/news/" + id + "/edit");
  await until(() => enabled(s, "Save As Draft"), "editor ready");
}
async function afterSave(s) {
  // The app navigates back itself only after the save response. Do not use
  // a database version as permission to discard a still-dirty browser form.
  await until(
    () =>
      evaluate(
        s,
        `["/dashboard/news","/dashboard/news/"].includes(location.pathname)&&!document.querySelector('input[aria-label="Title"]')`,
      ),
    "save finished and list restored",
  );
}
async function screenshot(s, name) {
  await writeFile(
    join(output, name + ".png"),
    Buffer.from(
      (await cdp("Page.captureScreenshot", { format: "png" }, s)).data,
      "base64",
    ),
  );
}
async function cleanup() {
  if (cleaned) return;
  cleaned = true;
  ws?.close();
  for (const child of [app, backend, chrome, publicApp, publicBuild])
    if (child?.pid)
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {}
  await sleep(500);
  denyProxy.closeAllConnections();
  canary.closeAllConnections();
  await Promise.all(
    [denyProxy, canary].map(
      (server) => new Promise((resolve) => server.close(resolve)),
    ),
  );
  await rm(profile, { recursive: true, force: true });
}
const terminate = () => {
  void cleanup().finally(() => process.exit(143));
};
process.once("SIGTERM", terminate);
process.once("SIGINT", terminate);
try {
  await until(
    async () => (await fetch(api + "/__journey23")).ok,
    "synthetic API",
  );
  await until(async () => (await fetch(base + "/dashboard/")).ok, "Vite");
  await until(
    async () => (await fetch("http://127.0.0.1:9293/json/version")).ok,
    "Chrome",
  );
  const version = await (
    await fetch("http://127.0.0.1:9293/json/version")
  ).json();
  console.log("Browser " + version.Browser);
  ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  // Retain diagnostics rather than treating all CDP races as application errors.
  // A paused request may disappear during a navigation; tolerate ONLY a
  // known invalid interception error correlated with a canceled network ID.
  const safeMessage = (value) =>
    String(value ?? "")
      .split("\n")[0]
      .replace(/https?:\/\/[^\s]+/g, "[url]")
      .slice(0, 200);
  function eventCall(kind, promise, networkId, sessionId, interceptionId) {
    const fields = { kind, networkId, sessionId, interceptionId };
    record("command-sent", fields);
    void promise.then(
      () => record("command-ok", fields),
      (error) => {
        record("command-error", {
          ...fields,
          error: safeMessage(error.message),
        });
        protocolErrors.push({
          kind,
          networkId,
          sessionId,
          error: safeMessage(error.message),
        });
      },
    );
  }
  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (
      [
        "Network.requestWillBeSent",
        "Network.loadingFailed",
        "Network.loadingFinished",
        "Network.responseReceived",
      ].includes(msg.method)
    ) {
      const p = msg.params;
      record(msg.method, {
        sessionId: msg.sessionId,
        networkId: p.requestId,
        cdpTime: p.timestamp,
        routeClass: routeClass(p.request?.url ?? p.response?.url),
        resourceType: p.type,
        canceled: p.canceled,
        blockedReason: p.blockedReason,
        errorText: safeMessage(p.errorText),
        status: p.response?.status,
        redirect: !!p.redirectResponse,
      });
    }
    if (
      msg.method === "Network.loadingFailed" &&
      msg.params.canceled === true
    ) {
      canceledRequests.add(msg.sessionId + ":" + msg.params.requestId);
    }
    if (msg.method === "Fetch.requestPaused") {
      const {
        request: { url },
        requestId,
        networkId,
      } = msg.params;
      record("Fetch.requestPaused", {
        sessionId: msg.sessionId,
        networkId,
        interceptionId: requestId,
        routeClass: routeClass(url),
        resourceType: msg.params.resourceType,
        redirectedRequestId: msg.params.redirectedRequestId,
      });
      if (url.startsWith("https://assets.fixture.invalid/")) {
        eventCall(
          "fulfill_fixture",
          cdp(
            "Fetch.fulfillRequest",
            {
              requestId,
              responseCode: 200,
              responseHeaders: [{ name: "Content-Type", value: "image/png" }],
              body: PIXEL,
            },
            msg.sessionId,
          ),
          networkId,
          msg.sessionId,
          requestId,
        );
      } else {
        protocolErrors.push({
          kind: "unexpected_fetch_pause",
          networkId,
          sessionId: msg.sessionId,
          error: "Unexpected non-fixture Fetch pause",
        });
        eventCall(
          "block_outbound",
          cdp(
            "Fetch.failRequest",
            { requestId, errorReason: "BlockedByClient" },
            msg.sessionId,
          ),
          networkId,
          msg.sessionId,
          requestId,
        );
      }
    }
    if (msg.method === "Page.javascriptDialogOpening") {
      unexpectedDialogs.push(msg.params.type);
      eventCall(
        "reject_unexpected_dialog",
        cdp("Page.handleJavaScriptDialog", { accept: false }, msg.sessionId),
        undefined,
        msg.sessionId,
      );
    }
    if (msg.method === "Runtime.exceptionThrown") {
      const detail = msg.params.exceptionDetails;
      exceptions.push({
        kind: "runtime",
        type: detail?.exception?.className ?? "unknown",
        message: safeMessage(detail?.exception?.description ?? detail?.text),
      });
    }
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    clearTimeout(p.timer);
    if (msg.error) p.reject(Error(msg.error.message));
    else p.resolve(msg.result);
  });
  await rm("apps/public-site/.next", { recursive: true, force: true });
  const env = {
    ...process.env,
    NODE_ENV: "production",
    NEXT_PUBLIC_API_URL: api,
    API_UPSTREAM_URL: api,
    NEXT_PUBLIC_PUBLIC_URL: publicBase,
    NEXT_PUBLIC_DASHBOARD_URL: base,
    DASHBOARD_UPSTREAM_URL: base,
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: "fixture-client.apps.googleusercontent.test",
    NEXT_PUBLIC_CAPTCHA_ENABLED: "false",
    NEXT_PUBLIC_CAPTCHA_SITE_KEY: "fixture-site-key",
    REVALIDATE_SECRET: "synthetic-journey23-cache-secret-only",
    NEXT_PUBLIC_TEST_SHOW_PRODUCTS: "0",
  };
  const log = openSync(join(output, "public-build.log"), "w");
  const build = (publicBuild = spawn(
    "pnpm",
    ["--filter", "public-site", "build"],
    { env, stdio: ["ignore", log, log], detached: true },
  ));
  let timer;
  const result = await new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      try {
        process.kill(-build.pid, "SIGTERM");
      } catch {}
      reject(Error("public build timeout"));
    }, 180000);
    build.on("error", reject);
    build.on("exit", resolve);
  }).finally(() => {
    clearTimeout(timer);
    closeSync(log);
  });
  assert.equal(result, 0, "Next production build");
  publicApp = spawn("pnpm", ["--filter", "public-site", "start"], {
    env,
    stdio: "ignore",
    detached: true,
  });
  await until(
    async () => (await fetch(publicBase)).ok,
    "public Next server",
    60000,
  );
  check(true, "actual production public build and isolated services started");

  const probe = await openSession([]);
  const probes = [
    ["GET", "http://proxy-test.invalid/blocked"],
    ["GET", "http://192.0.2.1/blocked"],
    ["GET", "http://127.0.0.1:" + canaryPort + "/blocked"],
    ["GET", "http://localhost:" + canaryPort + "/blocked"],
    ["CONNECT", "https://proxy-test.invalid/blocked"],
  ];
  for (const [method, url] of probes) {
    // CONNECT proxy sees authority; normal HTTP sees absolute URL.
    const k =
      method +
      " " +
      (method === "CONNECT" ? new URL(url).hostname + ":443" : url);
    const before = denied.get(k) ?? 0;
    await cdp("Page.navigate", { url }, probe);
    await until(
      () => (denied.get(k) ?? 0) > before,
      "deny proxy saw " + method + " probe",
      5000,
    );
    check(
      canaryHits === 0,
      "deny-only proxy blocks " + method + " non-allowlisted browser target",
    );
  }
  for (const origin of [api, base, publicBase]) {
    const path =
      origin === api ? "/__journey23" : origin === base ? "/dashboard/" : "/";
    await navigate(probe, origin + path);
    check(
      (await evaluate(probe, "location.origin")) === origin,
      "approved fixture origin reached " + origin,
    );
    check(
      !denied.has("GET " + origin + path),
      "approved fixture origin bypasses deny proxy",
    );
  }
  const pixelProbe = "https://assets.fixture.invalid/proxy-preflight.png";
  await navigate(probe, pixelProbe);
  await until(
    () => evaluate(probe, "document.querySelector('img')?.naturalWidth>0"),
    "fulfilled synthetic image loaded",
    5000,
  );
  check(
    !denied.has("CONNECT assets.fixture.invalid:443"),
    "synthetic image fulfilled without CONNECT",
  );
  check(
    canaryHits === 0,
    "browser transport preflight: zero unapproved loopback hits",
  );
  console.log(
    "PASS transport preflight: actual browser deny-only proxy and exact fixture allowlist",
  );

  const f = await state(),
    reporterCookies = await login(f.credentials[0]),
    editorCookies = await login(f.credentials[1]);
  const reporter = reporterCookies.join("; "),
    editor = editorCookies.join("; ");
  const writer = await openSession(reporterCookies),
    publisher = await openSession(editorCookies),
    reader = await openSession([], 390, 844);
  const anonymousCookies = await cdp(
    "Network.getCookies",
    { urls: [base, api, publicBase] },
    reader,
  );
  check(
    !anonymousCookies.cookies.some((c) => c.name === "dx_session"),
    "reader context has no staff session cookie",
  );
  const queryToken = "Journey23" + f.suffix;
  const original = queryToken + " reporter story",
    corrected = queryToken + " corrected story";
  const root = "/api/v1/admin/news",
    pub = "/api/v1/public/news";
  const searchPath = "/news?q=" + queryToken + "&categoryId=" + f.categoryId;
  const sectionPath = "/section/" + f.categorySlug;
  const publishBody = async (id) =>
    (await request(root + "/" + id, "GET", undefined, reporter)).body.data;
  async function browserText(path, text, expected = true) {
    await navigate(reader, publicBase + path);
    await until(
      async () => (await has(reader, text)) === expected,
      "anonymous browser visible content " + (expected ? "present" : "absent"),
    );
  }
  async function publicJson(path) {
    return request(path);
  }
  async function page(path) {
    const response = await fetch(publicBase + path);
    return { status: response.status, body: await response.text() };
  }
  async function exactRevision(id, version, stateName) {
    await until(
      async () => {
        const d = await publishBody(id);
        return d.revisionVersion === version && d.reviewState === stateName;
      },
      "persisted revision " + version + " " + stateName,
    );
    return publishBody(id);
  }
  async function apiAction(id, action, body, auth, status) {
    const r = await request(root + "/" + id + "/" + action, "POST", body, auth);
    assert.equal(r.status, status, action + " expected HTTP status");
    return r;
  }
  async function browserApprove(id, version) {
    await edit(publisher, id);
    await until(
      () => has(publisher, "Submitted snapshot · revision " + version),
      "publisher exact snapshot",
    );
    await until(
      () => enabled(publisher, "Approve and publish"),
      "approval enabled",
    );
    await click(publisher, "Approve and publish");
    await until(
      () => enabled(publisher, "Approve and publish now"),
      "human confirmation open",
    );
    await click(publisher, "Approve and publish now");
    await exactRevision(id, version, "APPROVED");
    await until(
      async () =>
        (await has(publisher, "Revision " + version + " · Approved")) ||
        !(await enabled(publisher, "Approve and publish now")),
      "approval UI completed",
    );
  }

  // 1. Actual title-only reporter UI and direct/public privacy.
  await navigate(writer, base + "/dashboard/news/create");
  await until(
    () => enabled(writer, "Save As Draft"),
    "new reporter form ready",
  );
  await field(writer, "Title", original);
  await click(writer, "Save As Draft");
  await afterSave(writer);
  const listed = await request(
    root + "?q=" + queryToken,
    "GET",
    undefined,
    reporter,
  );
  assert.equal(listed.status, 200);
  const entry = listed.body.data.find((x) => x.title === original);
  assert.ok(entry, "title-only UI draft listed to reporter");
  const id = entry.id,
    path = root + "/" + id;
  let d = await publishBody(id);
  const slug = d.slug,
    canonical = "/news/" + slug;
  check(
    d.title === original &&
      d.revisionVersion === 1 &&
      d.publicationStatus === "DRAFT" &&
      !d.categoryId &&
      !d.author &&
      !d.thumbnailUrl &&
      !d.content,
    "actual title-only draft saved privately",
  );
  const draftPublic = await Promise.all([
    publicJson(pub),
    publicJson(pub + "?q=" + queryToken),
    publicJson(pub + "/" + id),
    publicJson(pub + "/slug/" + slug),
  ]);
  check(
    draftPublic[0].body.data.every((x) => x.id !== id) &&
      draftPublic[1].body.meta.total === 0 &&
      draftPublic[2].status === 404 &&
      draftPublic[3].status === 404,
    "direct anonymous list/search/ID/slug exclude private draft",
  );
  const privatePages = await Promise.all([
    page("/"),
    page(searchPath),
    page(canonical),
    page("/news/" + id),
    page("/sitemap.xml"),
  ]);
  check(
    !privatePages[0].body.includes(original) &&
      !privatePages[1].body.includes(original) &&
      privatePages[2].status === 404 &&
      privatePages[3].status === 404 &&
      !privatePages[4].body.includes(canonical + "</loc>"),
    "actual anonymous pages and sitemap hide draft",
  );
  await browserText(searchPath, original, false);
  await apiAction(id, "submit", { newsId: id, version: 1 }, reporter, 400);
  await apiAction(id, "approve", { newsId: id, version: 1 }, reporter, 403);
  check(
    (await publishBody(id)).reviewState === "DRAFT",
    "invalid submission and unauthorized approval leave draft unchanged",
  );

  // Fill category and copy through the real API, then use the reporter's
  // actual dashboard uploader with synthetic storage signature/finalization.
  const patch = await request(
    path,
    "PUT",
    {
      expectedRevisionVersion: 1,
      categoryId: f.categoryId,
      author: "Synthetic reporter",
      content: "<p>Original synthetic article " + queryToken + "</p>",
      metaDescription: "Original summary " + queryToken,
    },
    reporter,
  );
  assert.equal(patch.status, 200, "complete private body and category");
  await edit(writer, id);
  await evaluate(
    writer,
    `(()=>{const bytes=Uint8Array.from(atob(${JSON.stringify(PIXEL)}),c=>c.charCodeAt(0));const file=new File([bytes],"journey-credit.png",{type:"image/png"});const transfer=new DataTransfer();transfer.items.add(file);const input=document.querySelector('input[type=file]');if(!input||input.disabled)throw Error("cover not available");input.files=transfer.files;input.dispatchEvent(new Event("change",{bubbles:true}));})()`,
  );
  await until(
    async () =>
      String(
        await evaluate(
          writer,
          "document.querySelector('img[alt=\"News thumbnail\"]')?.src",
        ),
      ).startsWith("https://assets.fixture.invalid/"),
    "verified image upload finalized",
  );
  const alt = "Synthetic geometric shapes",
    credit = "Fixture photographer";
  await field(writer, "Cover image alt text", alt);
  await field(writer, "Cover image credit", credit);
  await click(writer, "Save As Draft");
  await afterSave(writer);
  d = await exactRevision(id, 3, "DRAFT");
  const media = await state();
  check(
    media.signCount === 1 &&
      media.storedCount === 1 &&
      !!d.thumbnailPublicId &&
      d.thumbnailAltText === alt &&
      d.thumbnailCredit === credit,
    "reporter actual storage sign/upload/finalize and credited metadata saved (no product grants)",
  );
  await edit(writer, id);
  await until(
    () => enabled(writer, "Submit for review"),
    "reporter submission ready",
  );
  await click(writer, "Submit for review");
  await exactRevision(id, 3, "SUBMITTED");
  await until(
    () => has(writer, "Revision 3 · Submitted"),
    "reporter submitted UI complete",
  );
  await edit(publisher, id);
  await until(
    () => has(publisher, "Submitted snapshot · revision 3"),
    "editor exact submitted snapshot",
  );
  await field(
    publisher,
    "Return explanation",
    "Synthetic editorial feedback, add context",
  );
  await click(publisher, "Return for changes");
  await exactRevision(id, 3, "RETURNED");
  await until(() => has(publisher, "Returned"), "return UI complete");
  check(
    (await publicJson(pub + "/" + id)).status === 404,
    "returned revision remains private",
  );
  await edit(writer, id);
  await until(
    () => has(writer, "Synthetic editorial feedback, add context"),
    "reporter sees private feedback",
  );
  await field(writer, "Meta Description", "Revised context " + queryToken);
  await click(writer, "Save As Draft");
  await afterSave(writer);
  await exactRevision(id, 4, "DRAFT");
  await edit(writer, id);
  await until(() => enabled(writer, "Submit for review"), "resubmit ready");
  await click(writer, "Submit for review");
  await exactRevision(id, 4, "SUBMITTED");
  await until(
    () => has(writer, "Revision 4 · Submitted"),
    "resubmit UI complete",
  );
  await browserApprove(id, 4);
  const first = (await publicJson(pub + "/" + id)).body.data;
  check(
    first.title === original &&
      first.slug === slug &&
      first.publishedAt &&
      first.thumbnailAltText === alt &&
      first.thumbnailCredit === credit,
    "human exact approval publishes original revision and credit",
  );
  await screenshot(publisher, "publisher-approved");
  const lead = await request(root + "/lead", "POST", { newsId: id }, editor);
  assert.equal(lead.status, 200);
  await until(
    async () => {
      const pages = await Promise.all([
        page("/"),
        page(sectionPath),
        page(searchPath),
        page(canonical),
        page("/sitemap.xml"),
      ]);
      return (
        pages
          .slice(0, 4)
          .every((x) => x.status === 200 && x.body.includes(original)) &&
        pages[4].body.includes(canonical + "</loc>")
      );
    },
    "warmed public home, section, filtered search, detail, sitemap",
    60000,
  );
  await browserText("/", original);
  check(
    await evaluate(
      reader,
      `document.querySelector('#lead-story-title')?.textContent.includes(${JSON.stringify(original)})`,
    ),
    "homepage lead visibly points to approved story",
  );
  await browserText(sectionPath, original);
  check(
    await evaluate(
      reader,
      `[...document.querySelectorAll('a')].some(a=>a.getAttribute('href')===${JSON.stringify(canonical)}&&a.getAttribute("aria-label")===${JSON.stringify("Baca: " + original)})`,
    ),
    "section article link visible",
  );
  await browserText(searchPath, original);
  check(
    await evaluate(
      reader,
      `location.search.includes("categoryId=")&&[...document.querySelectorAll("a")].some(a=>a.getAttribute("href")===${JSON.stringify(canonical)}&&a.getAttribute("aria-label")===${JSON.stringify("Baca: " + original)})`,
    ),
    "filtered search retains category and article link",
  );
  await evaluate(
    reader,
    `(()=>{const link=[...document.querySelectorAll("a")].find(a=>a.getAttribute("href")===${JSON.stringify(canonical)}&&a.getAttribute("aria-label")===${JSON.stringify("Baca: " + original)}); if(!link)throw Error("accessible news link missing");setTimeout(()=>link.click(),0);return true;})()`,
  );
  await until(
    () =>
      evaluate(
        reader,
        `location.pathname===${JSON.stringify(canonical)}&&document.querySelector("article figure img")?.complete`,
      ),
    "anonymous actual article navigation",
  );
  check(
    await evaluate(
      reader,
      `document.querySelector('article figure img')?.alt===${JSON.stringify(alt)}&&document.querySelector('article figure figcaption')?.textContent.includes(${JSON.stringify(credit)})&&document.querySelector('link[rel="canonical"]')?.href===${JSON.stringify(publicBase + canonical)}`,
    ),
    "reader credit, alt and canonical URL correct",
  );
  await screenshot(reader, "reader-original");

  // Stage a material correction from the reporter UI and prove privacy
  // until exact human approval. Every save returns to the news list.
  await edit(writer, id);
  await field(writer, "Title", corrected);
  await field(writer, "Meta Description", "Corrected context " + queryToken);
  await evaluate(
    writer,
    "document.querySelector('input[aria-label=\"Material correction\"]').click()",
  );
  await until(
    () =>
      evaluate(
        writer,
        "!!document.querySelector('textarea[aria-label=\"Public correction note\"]')",
      ),
    "material correction field",
  );
  const note = "Synthetic public correction note";
  await field(writer, "Public correction note", note);
  await click(writer, "Save As Draft");
  await afterSave(writer);
  await exactRevision(id, 5, "DRAFT");
  await edit(writer, id);
  await until(
    () => enabled(writer, "Submit for review"),
    "correction submission ready",
  );
  await click(writer, "Submit for review");
  await exactRevision(id, 5, "SUBMITTED");
  await apiAction(id, "approve", { newsId: id, version: 5 }, reporter, 403);
  await apiAction(id, "approve", { newsId: id, version: 4 }, editor, 409);
  const stillOld = (await publicJson(pub + "/" + id)).body.data;
  check(
    stillOld.title === first.title &&
      stillOld.publishedAt === first.publishedAt &&
      stillOld.updatedAt === first.updatedAt,
    "unauthorized and stale approval preserve exact live revision and dates",
  );
  const beforeApproval = await Promise.all([
    page("/"),
    page(sectionPath),
    page(searchPath),
    page(canonical),
  ]);
  check(
    beforeApproval.every(
      (x) =>
        x.status === 200 &&
        x.body.includes(original) &&
        !x.body.includes(corrected) &&
        !x.body.includes(note),
    ),
    "warmed reader pages hide submitted correction",
  );
  await browserText(canonical, original);
  check(
    !(await has(reader, corrected)),
    "anonymous browser retains original until approval",
  );
  await browserApprove(id, 5);
  await until(
    async () => {
      const pages = await Promise.all([
        page("/"),
        page(sectionPath),
        page(searchPath),
        page(canonical),
        page("/sitemap.xml"),
      ]);
      return (
        pages
          .slice(0, 4)
          .every((x) => x.status === 200 && x.body.includes(corrected)) &&
        pages[4].body.includes(canonical + "</loc>")
      );
    },
    "approved correction visible across warmed cache",
    60000,
  );
  const latest = (await publicJson(pub + "/" + id)).body.data;
  check(
    latest.slug === slug &&
      latest.publishedAt === first.publishedAt &&
      latest.updatedAt > first.updatedAt &&
      latest.title === corrected,
    "approved correction retains canonical slug and original date, advances modified date",
  );
  await until(
    async () => {
      const h = await page(canonical);
      return h.body.includes(note);
    },
    "approved correction note public",
    60000,
  );
  await browserText(canonical, corrected);
  check(await has(reader, note), "actual public correction note visible");
  await screenshot(reader, "reader-correction");

  // Withdrawal: warm all paths, reject unauthorized/stale exact writes,
  // operate through the real publisher confirmation rather than DB editing.
  const withdrawal = {
    newsId: id,
    expectedRevisionVersion: 5,
    expectedLiveRevisionVersion: 5,
  };
  await apiAction(id, "withdraw", withdrawal, reporter, 403);
  await apiAction(
    id,
    "withdraw",
    { ...withdrawal, expectedRevisionVersion: 4 },
    editor,
    409,
  );
  check(
    (await publicJson(pub + "/" + id)).body.data.title === corrected,
    "failed and denied withdrawal leave corrected version live",
  );
  await edit(publisher, id);
  await until(
    () => enabled(publisher, "Withdraw"),
    "publisher withdrawal ready",
  );
  await click(publisher, "Withdraw");
  await until(
    () => enabled(publisher, "Withdraw public copy"),
    "withdrawal human confirmation",
  );
  await click(publisher, "Withdraw public copy");
  await exactRevision(id, 6, "DRAFT");
  await until(
    async () => {
      const pages = await Promise.all([
        page("/"),
        page(sectionPath),
        page(searchPath),
        page(canonical),
        page("/news/" + id),
        page("/sitemap.xml"),
      ]);
      return (
        pages
          .slice(0, 3)
          .every((x) => x.status === 200 && !x.body.includes(corrected)) &&
        pages[3].status === 404 &&
        pages[4].status === 404 &&
        !pages[5].body.includes(canonical + "</loc>")
      );
    },
    "withdrawal removes story from warmed home, section, search, ID, slug and sitemap",
    60000,
  );
  const removed = await Promise.all([
    publicJson(pub + "/" + id),
    publicJson(pub + "/slug/" + slug),
    publicJson(pub + "?q=" + queryToken),
    publicJson(pub + "/lead"),
  ]);
  check(
    removed[0].status === 404 &&
      removed[1].status === 404 &&
      removed[2].body.meta.total === 0 &&
      removed[3].body.data === null,
    "direct anonymous origin withdraws ID/slug/search/lead",
  );
  await browserText(searchPath, corrected, false);
  await browserText(canonical, corrected, false);
  const recovered = await publishBody(id);
  check(
    recovered.publicationStatus === "DRAFT" &&
      recovered.title === corrected &&
      recovered.liveSnapshot === null,
    "withdrawal preserves saved private working revision",
  );
  const history = (await request(path + "/history", "GET", undefined, editor))
    .body.data;
  check(
    history.filter((x) => x.kind === "WITHDRAWN").length === 1,
    "one withdrawal audit event, no duplicate",
  );
  // Give the browser a bounded opportunity to deliver cancellation events
  // already in flight; never hide an uncorrelated protocol or runtime error.
  await sleep(150);
  const canceledProtocol = [],
    unexpectedProtocol = [];
  for (const e of protocolErrors) {
    const canceled =
      e.networkId &&
      canceledRequests.has(e.sessionId + ":" + e.networkId) &&
      /invalid interception|no resource with given identifier/i.test(e.error);
    (canceled ? canceledProtocol : unexpectedProtocol).push({
      kind: e.kind,
      error: e.error,
    });
  }
  console.log(
    "JOURNEY23_BROWSER_DIAGNOSTICS " +
      JSON.stringify({
        unexpectedDialogs,
        exceptions,
        unexpectedProtocol,
        correlatedCanceledProtocol: canceledProtocol,
      }),
  );
  check(
    unexpectedDialogs.length === 0 &&
      exceptions.length === 0 &&
      unexpectedProtocol.length === 0,
    "no unexpected beforeunload dialogs, runtime or uncorrelated protocol errors",
  );
  check(canaryHits === 0, "unapproved loopback canary remained untouched");
  console.log("PASS complete isolated reporter-to-reader journey");
} finally {
  try {
    await writeFile(
      join(output, "cdp-lifecycle.jsonl"),
      lifecycle.map((x) => JSON.stringify(x)).join("\n") + "\n",
    );
  } finally {
    await cleanup();
    process.removeListener("SIGTERM", terminate);
    process.removeListener("SIGINT", terminate);
  }
}
