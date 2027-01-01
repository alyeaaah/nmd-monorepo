// Local-only fixture for the built dashboard browser acceptance test.
// Never run this against a hosted database or with real accounts.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

async function main() {
const db = new URL(process.env.DATABASE_URL ?? "");
assert.equal(process.env.NODE_ENV, "test");
assert.equal(process.env.RBAC_TEST_DATABASE, "1");
assert.equal(db.hostname, "127.0.0.1");
assert.match(db.pathname, /^\/review51_[a-z0-9_]+$/);
const origin = "http://127.0.0.1:4185";
const id = randomUUID().slice(0, 8);
const role = await fixtureRole(`review51_${id}`, ["dashboard.view", "news.view", "news.create", "news.update", "news_categories.view"]);
const publisher = await fixtureRole(`review51_publisher_${id}`, ["dashboard.view", "news.view", "news.create", "news.update", "news_categories.view", "news.publish"]);
const staff = await Promise.all([fixtureUser([role]), fixtureUser([publisher]), fixtureUser([publisher])]);
const category = await prisma.newsCategory.create({ data: { name: "Synthetic Review Section", slug: `synthetic-review-${id}`, status: true } });
const password = "fixture-only-strong-password1";
const passwordHash = await bcrypt.hash(password, 4);
await Promise.all(staff.map(({ user }) => prisma.user.update({
  where: { id: user.id }, data: { passwordHash, emailVerifiedAt: new Date() },
})));
const credentials = staff.map(({ user }) => ({ email: user.email, password }));
const app = createApp();
let failSave = false, failGet = false, slowGet = false, failQueue = false, saves = 0, reviews = 0, uploadAttempts = 0;
const server = createServer(async (req, res) => {
  const path = new URL(req.url ?? "/", origin).pathname;
  const json = (status: number, data: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json", "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Credentials": "true", "Access-Control-Allow-Headers": "content-type",
      "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,OPTIONS" });
    res.end(JSON.stringify(data));
  };
  if (path === "/__review51" && req.method === "GET") return json(200, {credentials,saves,reviews,uploadAttempts,categoryId:String(category.id)});
  if (path === "/__review51" && req.method === "POST") {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const state = JSON.parse(Buffer.concat(chunks).toString());
    if (state.retireHistoricalActor === true) {
      // Fixed synthetic fixture account only; history must keep its actor ID.
      await prisma.user.delete({ where: { id: staff[2].user.id } });
      return json(200, { ok: true, actorId: staff[2].user.id });
    }
    failSave = Boolean(state.failSave); failGet = Boolean(state.failGet); slowGet = Boolean(state.slowGet); failQueue = Boolean(state.failQueue);
    return json(200, {ok:true});
  }
  if (path === "/api/v1/admin/media/direct-uploads" || path.startsWith("/api/v1/admin/media/direct-uploads/")) {
    if (req.method === "OPTIONS") return json(204, null);
    uploadAttempts++;
    return json(503, {message:"Synthetic upload failure"});
  }
  if (path === "/api/v1/admin/news" && req.method === "GET" &&
      new URL(req.url ?? "/", origin).searchParams.get("reviewState") === "SUBMITTED" && failQueue) {
    return json(503, {message:"Synthetic review queue failure"});
  }
  if (/^\/api\/v1\/admin\/news\/\d+$/.test(path)) {
    if ((req.method === "PATCH" || req.method === "PUT")) {
      saves++;
      if (failSave) return json(503, {message:"Synthetic save failure; retry"});
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    if (req.method === "GET" && failGet) return json(503, {message:"Synthetic revision load failure"});
    if (req.method === "GET" && slowGet) await new Promise(resolve => setTimeout(resolve, 1200));
  }
  if (/^\/api\/v1\/admin\/news\/\d+\/(submit|approve|return)$/.test(path) && req.method === "POST") reviews++;
  app(req,res);
});
server.listen(8185, "127.0.0.1", () => console.log("Synthetic editorial review API ready"));
process.on("SIGTERM", () => server.close(() => { void prisma.$disconnect().then(() => process.exit(0)); }));

}
void main().catch(error => { console.error(error); process.exit(1); });
