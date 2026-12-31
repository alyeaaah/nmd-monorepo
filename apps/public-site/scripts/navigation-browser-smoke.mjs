import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const chromePath = "/usr/bin/google-chrome-stable";
const baseUrl = "http://127.0.0.1:5173";
const cdpPort = 9222;
const outputDir = process.env.RUNNER_TEMP ?? "/tmp";
let app;
let chrome;
let socket;
let sequence = 0;
const pending = new Map();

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

async function stop(child) {
  if (!child || child.exitCode !== null) return;
  try {
    if (child.pid) process.kill(-child.pid, "SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
}

async function main() {
  app = spawn("pnpm", ["--filter", "public-site", "start"], {
    stdio: ["ignore", "inherit", "inherit"],
    env: process.env,
    detached: true,
  });
  chrome = spawn(chromePath, [
    "--headless=new",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${outputDir}/issue-5-chrome-profile`,
    "about:blank",
  ], { stdio: "inherit", detached: true });

  try {
    console.log("Waiting for the production app and preinstalled Chrome.");
    await waitFor(async () => (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).ok, "Chrome DevTools endpoint");
    await waitFor(async () => (await fetch(baseUrl)).ok, "production Next server", 60000);
    console.log("Creating Chrome page target.");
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
      const waiter = pending.get(message.id);
      if (!waiter) return;
      pending.delete(message.id);
      clearTimeout(waiter.timer);
      if (message.error) waiter.reject(new Error(message.error.message));
      else waiter.resolve(message.result ?? {});
    });

    await cdp("Page.enable");
    await cdp("Runtime.enable");
    await setViewport(1440, 900);
    await navigate("/about");

    const desktop = await evaluate(`(() => {
      const nav = document.querySelector('header nav[aria-label="Primary navigation"]');
      const anchors = [...nav.querySelectorAll('a')].map((a) => ({
        label: a.innerText.trim().replace(/\\s+/g, " "),
        path: new URL(a.href).pathname,
      }));
      return {
        visible: getComputedStyle(nav).display !== "none",
        anchors,
        productsInFooter: [...document.querySelectorAll("footer a")].some((a) => a.innerText.trim() === "Products"),
      };
    })()`);
    check(desktop.visible, "desktop primary navigation is visible at 1440px");
    const expected = [
      ["/", "Home"],
      ["/news", "News & Insights"],
      ["/about", "About"],
      ["/about/editorial", "Editorial Standards"],
      ["/contact", "Contact"],
      ["/auth/login", "Staff sign in"],
    ];
    for (const [path, label] of expected) {
      check(desktop.anchors.some((link) => link.path === path && link.label === label), `desktop link ${label} points to ${path}`);
    }
    check(!desktop.anchors.some((link) => link.label === "Products") && !desktop.productsInFooter, "Products is absent when the catalog setting is off");
    await screenshot("issue-5-desktop");

    await setViewport(390, 844);
    await delay(300);
    const beforeOpen = await evaluate(`(() => {
      const button = document.querySelector('button[aria-controls="mobile-primary-navigation"]');
      const nav = document.querySelector("#mobile-primary-navigation");
      return { buttonVisible: getComputedStyle(button).display !== "none", navPresent: Boolean(nav) };
    })()`);
    check(beforeOpen.buttonVisible && !beforeOpen.navPresent, "narrow layout shows the closed menu control at 390px");
    await evaluate('document.querySelector(\'button[aria-controls="mobile-primary-navigation"]\').click()');
    check(await evaluate('document.querySelector(\'button[aria-controls="mobile-primary-navigation"]\').getAttribute("aria-expanded")') === "true", "menu opens on click");
    check(await evaluate('getComputedStyle(document.querySelector("#mobile-primary-navigation")).display !== "none"'), "mobile navigation is visible when open");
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
    check(!homepage.productSection, "homepage catalog section is hidden when the catalog setting is off");
    check(!homepage.horizontalOverflow, "desktop homepage has no horizontal overflow");
    await screenshot("issue-6-home-desktop");

    await evaluate('document.querySelector(\'#lead-story-title a\').click()');
    await waitFor(async () => (await evaluate("location.pathname")) === "/news/synthetic-homepage-lead", "lead link to open an existing article route");
    await waitFor(async () => await evaluate('document.querySelector("main h1")?.innerText.trim() === "Synthetic homepage lead"'), "lead article content to finish rendering after client navigation");
    const leadArticleDom = await evaluate(`(() => {
      const main = document.querySelector('main');
      const heading = document.querySelector('article header h1');
      return { mainCount: document.querySelectorAll('main').length, heading: heading?.innerText.trim(), headingInMain: Boolean(main && heading && main.contains(heading)) };
    })()`);
    check(leadArticleDom.mainCount === 1 && leadArticleDom.headingInMain, "lead article has one main landmark containing its heading");
    check(await evaluate('document.querySelector("main h1")?.innerText.trim()') === "Synthetic homepage lead", "lead destination renders the expected article");

    await navigate("/");
    await evaluate('document.querySelectorAll(\'#news article a[href^="/news/"]\')[1].click()');
    await waitFor(async () => (await evaluate("location.pathname")) === "/news/synthetic-latest-three", "latest link to open an existing article route");
    await waitFor(async () => await evaluate('document.querySelector("main h1")?.innerText.trim() === "Synthetic latest story three"'), "latest article content to finish rendering after client navigation");
    const latestArticleDom = await evaluate(`(() => {
      const main = document.querySelector('main');
      const heading = document.querySelector('article header h1');
      return { mainCount: document.querySelectorAll('main').length, heading: heading?.innerText.trim(), headingInMain: Boolean(main && heading && main.contains(heading)) };
    })()`);
    check(latestArticleDom.mainCount === 1 && latestArticleDom.headingInMain, "latest article has one main landmark containing its heading");
    check(await evaluate('document.querySelector("main h1")?.innerText.trim()') === "Synthetic latest story three", "latest destination renders the expected article");

    await navigate("/");
    await setViewport(390, 844);
    await delay(300);
    check(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), "mobile homepage has no horizontal overflow at 390px");
    check(await evaluate('Boolean(document.querySelector("#lead-story-title a")?.getAttribute("href"))'), "mobile lead remains a link");
    await evaluate("document.activeElement?.blur()");
    let mobileLeadFocused = false;
    for (let i = 0; i < 16 && !mobileLeadFocused; i += 1) {
      await key("Tab", 9);
      mobileLeadFocused = await evaluate("document.activeElement === document.querySelector('#lead-story-title a')");
    }
    check(mobileLeadFocused, "Tab reaches the mobile homepage lead link");
    await screenshot("issue-6-home-mobile");

    const stats = await (await fetch("http://127.0.0.1:8081/__smoke-stats")).json();
    check(stats.feedRequests > 0 && stats.leadRequests > 0, "homepage queried the synthetic lead and feed endpoints");
    check(stats.homepageProductRequests === 0, "hidden homepage catalog made no homepage product request");
    console.log("Browser smoke completed using preinstalled Chrome and synthetic local API responses.");
  } finally {
    if (socket?.readyState === WebSocket.OPEN) socket.close();
    await stop(chrome);
    await stop(app);
    for (const waiter of pending.values()) clearTimeout(waiter.timer);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
