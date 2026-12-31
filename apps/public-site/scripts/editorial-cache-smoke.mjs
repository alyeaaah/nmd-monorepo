// Real built Next + disposable PostgreSQL backend + loopback-only fixture.
// No remote services. Run after starting news-private-preview-fixture.ts and
// production Next with the same synthetic REVALIDATE_SECRET.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const api = "http://127.0.0.1:8185",
  site = "http://127.0.0.1:5173";
const secret = "synthetic-preview-revalidation-secret-53-only";
assert.equal(process.env.NODE_ENV, "test");
assert.equal(process.env.RBAC_TEST_DATABASE, "1");
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, "127.0.0.1");
assert.match(db.pathname, /^\/preview50_[a-z0-9_]+$/);
const check = (condition, label) => {
  assert.ok(condition, label);
  console.log("PASS " + label);
};
async function http(path, method = "GET", body, cookie) {
  const r = await fetch(api + path, {
    method,
    headers: {
      Origin: "http://127.0.0.1:4185",
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return {
    status: r.status,
    body: await r.json(),
    cookies: r.headers.getSetCookie(),
  };
}
const fixture = () => http("/__preview50");
const fault = (cacheFault) =>
  http("/__preview50", "POST", { cacheFault, enableRealRevalidation: true });
async function login(credential) {
  const response = await http("/api/v1/auth/login", "POST", credential);
  assert.equal(response.status, 200);
  return response.cookies.map((c) => c.split(";")[0]).join("; ");
}
async function page(path) {
  const r = await fetch(site + path);
  return {
    status: r.status,
    html: await r.text(),
    cache: r.headers.get("x-nextjs-cache"),
  };
}
const initial = await fixture();
assert.equal(initial.status, 200);
const { credentials, categoryId, categorySlug } = initial.body;
const publisher = await login(credentials[1]);
const root = "/api/v1/admin/news";
const titlePrefix = "Cache22Fixture";
async function create(title) {
  const r = await http(
    root,
    "POST",
    {
      title,
      author: "Synthetic editor",
      thumbnailUrl: "https://preview50.invalid/cache22-cover.svg",
      thumbnailAltText: "Synthetic news cover",
      categoryId,
      content: "<p>" + title + " body</p>",
      metaDescription: "Synthetic " + title,
    },
    publisher,
  );
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.data;
}
async function submit(id, version) {
  const r = await http(
    root + "/" + id + "/submit",
    "POST",
    { newsId: id, version },
    publisher,
  );
  assert.equal(r.status, 200, JSON.stringify(r.body));
}
async function approve(id, version) {
  const r = await http(
    root + "/" + id + "/approve",
    "POST",
    { newsId: id, version },
    publisher,
  );
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.data;
}
async function edit(id, version, title) {
  const r = await http(
    root + "/" + id,
    "PUT",
    {
      expectedRevisionVersion: version,
      title,
      content: "<p>" + title + " body</p>",
      metaDescription: "Synthetic " + title,
    },
    publisher,
  );
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.data.revisionVersion;
}
async function withdraw(id, version, liveVersion) {
  const r = await http(
    root + "/" + id + "/withdraw",
    "POST",
    {
      newsId: id,
      expectedRevisionVersion: version,
      expectedLiveRevisionVersion: liveVersion,
    },
    publisher,
  );
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body;
}
function operator(command, tag) {
  const args = [
    "--filter",
    "backend-api",
    command === "check" ? "cache:check" : "cache:refresh",
    ...(tag ? [tag] : []),
  ];
  const r = spawnSync("pnpm", args, {
    encoding: "utf8",
    env: { ...process.env, PUBLIC_SITE_URL: api, REVALIDATE_SECRET: secret },
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(r.stdout.includes('"outcome":"revalidated"'));
  assert.ok(!(r.stdout + r.stderr).includes(secret));
}
await fault("none");
const first = await create(titlePrefix + "Anchor");
await submit(first.id, first.revisionVersion);
await approve(first.id, first.revisionVersion);
const target = await create(titlePrefix + "Original");
const id = target.id,
  slug = target.slug;
const paths = [
  "/",
  "/news",
  "/news?q=" + titlePrefix,
  "/section/" + categorySlug,
  "/news/" + first.slug,
  "/sitemap.xml",
  "/news/" + slug,
  "/news/" + id,
];
const sample = [];
const observed = async () => Promise.all(paths.map(page));
async function expectVisible(label, start, title, present) {
  const begin = Date.now();
  let states;
  do {
    states = await observed();
    const pagesOk = states
      .slice(0, 5)
      .every((x) => x.status === 200 && x.html.includes(title) === present);
    const sitemapOk =
      states[5].status === 200 &&
      states[5].html.includes("/news/" + slug + "</loc>") === present;
    const articleOk = states
      .slice(6)
      .every((x) =>
        present ? x.status === 200 && x.html.includes(title) : x.status === 404,
      );
    if (pagesOk && sitemapOk && articleOk) {
      const ms = Date.now() - start;
      sample.push({ label, elapsedMs: ms, pathCount: paths.length });
      check(true, label + ": all eight anonymous paths in " + ms + " ms");
      return;
    }
    await sleep(200);
  } while (Date.now() - begin < 55_000);
  console.log(
    "Path failure summary",
    paths.map((p, i) => ({
      path: p,
      status: states[i].status,
      title: states[i].html.includes(title),
      slug: states[i].html.includes("/news/" + slug + "</loc>"),
    })),
  );
  assert.fail(label + " did not converge");
}
await fault("none");
operator("check");
check(true, "authenticated non-mutating configuration check");
const denied = await fetch(site + "/api/revalidate", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-revalidate-secret": "wrong",
  },
  body: '{"tags":["news"]}',
});
check(denied.status === 401, "invalid secret rejected");
const malformed = await fetch(site + "/api/revalidate", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-revalidate-secret": secret,
  },
  body: "{",
});
check(malformed.status === 400, "malformed authenticated body rejected");
const initialWarm = await observed();
check(
  initialWarm.slice(0, 5).every((x) => x.status === 200) &&
    initialWarm.slice(6).every((x) => x.status === 404),
  "all public paths warmed before publication",
);
await submit(id, target.revisionVersion);
let start = Date.now();
let current = await approve(id, target.revisionVersion);
await expectVisible("publish", start, target.title, true);
const leadStart = Date.now();
const lead = await http(root + "/lead", "POST", { newsId: id }, publisher);
assert.equal(lead.status, 200, JSON.stringify(lead.body));
let leadDeadline = Date.now() + 55_000,
  leadVisible = false;
while (Date.now() < leadDeadline) {
  const r = await http("/api/v1/public/news/lead");
  const h = await page("/");
  const leadMarkup =
    h.html.match(/<h2[^>]*id="lead-story-title"[^>]*>[\s\S]*?<\/h2>/)?.[0] ??
    "";
  if (r.body.data?.id === id && leadMarkup.includes(target.title)) {
    leadVisible = true;
    break;
  }
  await sleep(200);
}
check(
  leadVisible,
  "lead selection visible in dedicated homepage heading and origin",
);
sample.push({ label: "lead", elapsedMs: Date.now() - leadStart, pathCount: 1 });
const title = titlePrefix + "Edited";
let version = await edit(id, current.revisionVersion, title);
await submit(id, version);
check(
  (await page("/news/" + slug)).html.includes(target.title),
  "unapproved candidate is not public",
);
start = Date.now();
current = await approve(id, version);
await expectVisible("approved edit", start, title, true);
check(
  (await http("/api/v1/public/news/" + id)).body.data.title === title,
  "direct reader API returns approved revision",
);
for (const mode of ["missing", "reject", "timeout"]) {
  const warm = await observed(); // warm public cache before committed withdrawal
  check(
    warm.slice(6).every((r) => r.status === 200 && r.html.includes(title)),
    mode + ": live detail warm",
  );
  await fault(mode);
  const before = Date.now();
  const result = await withdraw(
    id,
    current.revisionVersion,
    current.liveRevisionVersion ?? current.revisionVersion,
  );
  const expected = mode === "missing" ? "not_configured" : "failed";
  check(
    result.publicCacheRefresh === expected,
    mode + ": failure separate from successful withdrawal",
  );
  check(
    (await http("/api/v1/public/news/" + id)).status === 404,
    mode + ": origin withdrawal committed",
  );
  if (mode === "timeout")
    check(
      Date.now() - before >= 4500 && Date.now() - before < 6500,
      "timeout is bounded",
    );
  await fault("none");
  start = Date.now();
  operator("check");
  operator("refresh", "news");
  await expectVisible(mode + " recovery", start, title, false);
  const history = await http(
    root + "/" + id + "/history",
    "GET",
    undefined,
    publisher,
  );
  check(
    history.body.data.filter((x) => x.kind === "WITHDRAWN").length ===
      ["missing", "reject", "timeout"].indexOf(mode) + 1,
    "operator retry did not repeat withdrawal",
  );
  if (mode !== "timeout") {
    await submit(id, result.data.revisionVersion);
    start = Date.now();
    current = await approve(id, result.data.revisionVersion);
    await expectVisible(mode + " republish", start, title, true);
  }
}
console.log("CACHE22_SYNTHETIC_LATENCIES " + JSON.stringify(sample));
