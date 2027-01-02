const { chromium } = require(
  process.env.NMDC_PLAYWRIGHT_MODULE || "playwright",
);
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const origin = "http://127.0.0.1:5173";
assert.equal(process.env.NMDC_READER_FIXTURE, "1");
assert.equal(new URL(process.env.NEXT_PUBLIC_PUBLIC_URL).hostname, "127.0.0.1");
async function start(api, preview) {
  const proc = spawn(
    "node",
    ["node_modules/next/dist/bin/next", "start", "-p", "5173"],
    {
      env: {
        ...process.env,
        API_UPSTREAM_URL: "http://127.0.0.1:" + api,
        NMDC_READER_AD_PREVIEW: preview ? "true" : "false",
      },
      stdio: "ignore",
    },
  );
  for (let i = 0; i < 40; i++) {
    try {
      let r = await fetch(origin + "/theme-init.js");
      if (r.ok) return proc;
    } catch {}
    await pause(200);
  }
  proc.kill();
  throw Error("Next server did not start");
}
async function stop(proc) {
  proc.kill();
  await new Promise((r) => {
    proc.once("exit", r);
    setTimeout(r, 1500);
  });
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_BIN || "/tmp/nmdc-chromium",
    args: ["--no-sandbox", "--disable-gpu"],
  });
  let proc;
  const requests = [],
    errors = [];
  let count = 0;
  async function page(width, theme) {
    const c = await browser.newContext({
      viewport: { width, height: 900 },
      colorScheme: theme,
    });
    const p = await c.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (
        m.type() === "error" &&
        /hydration|did not match|Minified React error #(?:418|423|425)/i.test(
          m.text(),
        )
      )
        errors.push(m.text());
    });
    p.on("request", (r) => requests.push(r.url()));
    await p.route("**/*", (r) =>
      ["127.0.0.1", "localhost"].includes(new URL(r.request().url()).hostname)
        ? r.continue()
        : r.abort(),
    );
    return { c, p };
  }
  async function go(p, path, theme) {
    const r = await p.goto(origin + path, { waitUntil: "domcontentloaded" });
    // App Router emits its own minimal error document before hydrating the
    // requested not-found/error layout; normal successful pages retain the
    // strict pre-hydration first-paint check.
    if (r.status() >= 400)
      await p.waitForFunction(
        (t) => document.documentElement.dataset.theme === t,
        theme,
      );
    assert.equal(await p.locator("html").getAttribute("data-theme"), theme);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      path + " overflow",
    );
    return r;
  }
  async function expectedSlot(p, placement, preview) {
    const slot = p.locator(`[data-ad-placement="${placement}"]`);
    if (!preview) {
      assert.equal(await slot.count(), 0);
      return;
    }
    const w = await slot.evaluate((e) => e.clientWidth);
    const expected =
      w >= (placement === "home-after-headlines" ? 970 : 728)
        ? [placement === "home-after-headlines" ? 970 : 728, 90]
        : w >= 320
          ? [320, 100]
          : null;
    let labels = await slot
      .getByText("Ruang iklan (pratinjau desain)", { exact: true })
      .all();
    let boxes = [];
    for (const l of labels) {
      if (await l.isVisible()) boxes.push(await l.boundingBox());
    }
    assert.equal(boxes.length, expected ? 1 : 0, placement + " " + w);
    if (expected) {
      assert.equal(boxes[0].width, expected[0]);
      assert.equal(boxes[0].height, expected[1]);
    }
    console.log("PASS slot", placement, w, expected);
    count++;
  }
  try {
    if (process.env.NMDC_READER_STATE_ONLY !== "1") {
      proc = await start(8081, false);
      if (process.env.NMDC_READER_OUTAGE_ONLY === "1") {
        const { c, p } = await page(390, "light");
        const outage = await go(p, "/news/outage-article", "light");
        await p
          .getByText("Artikel sementara tidak tersedia", { exact: true })
          .last()
          .waitFor({ state: "visible" });
        assert.equal(
          await p.getByRole("link", { name: "Coba lagi" }).getAttribute("href"),
          "/news/outage-article",
        );
        assert.match(
          await p.locator('meta[name="robots"]').first().getAttribute("content"),
          /noindex/,
        );
        assert.notEqual(outage.status(), 404);
        assert.equal(await p.locator("#article-headline").count(), 0);
        const missing = await go(p, "/news/private-draft", "light");
        assert.equal(missing.status(), 404);
        assert.equal(await p.locator("#article-headline").count(), 0);
        assert.match(
          await p.locator('meta[name="robots"]').first().getAttribute("content"),
          /noindex/,
        );
        console.log(
          "PASS article outage vs unknown",
          outage.status(),
          missing.status(),
        );
        await c.close();
        return;
      }
      for (const theme of ["light", "dark"]) {
        let { c, p } = await page(390, theme);
        await go(p, "/", theme);
        await expectedSlot(p, "home-after-headlines", false);
        assert(
          await p.getByRole("heading", { name: "Sorotan Rubrik" }).isVisible(),
        );
        await go(p, "/news/cerita-1", theme);
        await expectedSlot(p, "article-after-lede", false);
        assert(
          await p
            .getByText("Pembuka berita yang aman", { exact: false })
            .isVisible(),
        );
        await go(p, "/news?q=unmatched", theme);
        assert(
          await p.getByText("Tidak ada hasil", { exact: true }).isVisible(),
        );
        assert.equal(
          await p
            .getByRole("link", { name: "Hapus filter" })
            .getAttribute("href"),
          "/news",
        );
        await c.close();
      }
      await stop(proc);
      proc = await start(8081, true);
      for (const theme of ["light", "dark"])
        for (const width of [320, 390, 768, 1024, 1440]) {
          const { c, p } = await page(width, theme);
          await go(p, "/", theme);
          await expectedSlot(p, "home-after-headlines", true);
          const order = await p.evaluate(
            () =>
              Boolean(
                document
                  .querySelector("#news")
                  .compareDocumentPosition(
                    document.querySelector(
                      '[data-ad-placement="home-after-headlines"]',
                    ),
                  ) & Node.DOCUMENT_POSITION_FOLLOWING,
              ) &&
              Boolean(
                document
                  .querySelector('[data-ad-placement="home-after-headlines"]')
                  .compareDocumentPosition(
                    document.querySelector("#rubric-highlights"),
                  ) & Node.DOCUMENT_POSITION_FOLLOWING,
              ),
          );
          assert(order);
          if (width === 390 || width === 1440)
            await p.screenshot({
              path: `/tmp/nmdc215-home-preview-${theme}-${width}.png`,
              fullPage: true,
            });
          await go(p, "/news/cerita-1", theme);
          await expectedSlot(p, "article-after-lede", true);
          assert(await p.getByText("Paragraf setelah subjudul.").isVisible());
          assert(
            await p.evaluate(() => {
              const slot = document.querySelector(
                '[data-ad-placement="article-after-lede"]',
              );
              const h = [...document.querySelectorAll("h2,h3")].find(
                (e) => e.textContent === "Subjudul berita",
              );
              const lede = [...document.querySelectorAll("p")].find((e) =>
                e.textContent.includes("Pembuka berita yang aman"),
              );
              return (
                Boolean(
                  lede.compareDocumentPosition(slot) &
                  Node.DOCUMENT_POSITION_FOLLOWING,
                ) &&
                Boolean(
                  slot.compareDocumentPosition(h) &
                  Node.DOCUMENT_POSITION_FOLLOWING,
                )
              );
            }),
          );
          if (width === 390 || width === 1440)
            await p.screenshot({
              path: `/tmp/nmdc215-article-preview-${theme}-${width}.png`,
              fullPage: true,
            });
          await c.close();
        }
      let { c, p } = await page(390, "light");
      await go(p, "/news/cerita-2", "light");
      assert.equal(
        await p.locator('[data-ad-placement="article-after-lede"]').count(),
        0,
      );
      const invalid = await go(p, "/news/private-draft", "light");
      assert.equal(
        (await p
          .locator("main")
          .getByText("Artikel tidak tersedia", { exact: true })
          .count()) > 0,
        true,
      );
      console.log(
        "PASS short article omitted, private path status",
        invalid.status(),
      );
      await c.close();
      await stop(proc);
    }
    proc = await start(8082, false);
    for (const theme of ["light", "dark"]) {
      let { c, p } = await page(390, theme);
      await go(p, "/", theme);
      for (const t of [
        "Belum ada headline",
        "Belum ada berita terbaru",
        "Belum ada berita Nasional",
        "Belum ada cerita visual",
      ])
        assert(await p.getByText(t, { exact: true }).isVisible(), t);
      await p.screenshot({
        path: `/tmp/nmdc215-empty-${theme}.png`,
        fullPage: true,
      });
      await go(p, "/section/nasional", theme);
      assert(
        await p
          .getByText("Belum ada berita Nasional", { exact: true })
          .isVisible(),
      );
      await go(p, "/section/nasional?page=2", theme);
      assert(
        await p
          .getByText("Belum ada artikel pada halaman ini", { exact: true })
          .isVisible(),
      );
      await go(p, "/products", theme);
      assert(
        await p.getByText("Belum ada produk", { exact: true }).isVisible(),
      );
      await c.close();
      console.log("PASS empty states", theme);
    }
    await stop(proc);
    proc = await start(8083, false);
    for (const theme of ["light", "dark"]) {
      let { c, p } = await page(390, theme);
      await go(p, "/", theme);
      assert(
        await p
          .getByText("Cerita visual sementara tidak tersedia", { exact: true })
          .isVisible(),
      );
      assert(
        await p
          .getByText("Berita rubrik sementara tidak tersedia", { exact: true })
          .isVisible(),
      );
      assert(await p.locator("#lead-story-title").isVisible());
      await p.screenshot({
        path: `/tmp/nmdc215-partial-${theme}.png`,
        fullPage: true,
      });
      await go(p, "/news?q=preserved", theme);
      assert(
        await p
          .getByText("Berita sementara tidak tersedia", { exact: true })
          .isVisible(),
      );
      assert.match(
        await p
          .getByRole("link", { name: "Coba lagi" })
          .first()
          .getAttribute("href"),
        /q=preserved/,
      );
      await c.close();
      console.log("PASS partial and retry", theme);
    }
    await stop(proc);
    proc = await start(8084, false);
    ({ c, p } = await page(390, "light"));
    await go(p, "/", "light");
    assert(await p.getByText("Belum ada sorotan", { exact: true }).isVisible());
    assert.equal(await p.locator('nav[aria-label="Rubrik"]').count(), 0);
    await c.close();
    assert.deepEqual(errors, [], "no hydration/page errors");
    assert.deepEqual(
      requests.filter(
        (url) => !["127.0.0.1", "localhost"].includes(new URL(url).hostname),
      ),
      [],
      "no external calls",
    );
    console.log("PASS no external requests; slot checks", count);
  } finally {
    if (proc) await stop(proc);
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
