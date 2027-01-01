import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { env } from "../src/config/env";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import { signSession } from "../src/modules/v1/auth/session";
import { Client } from "pg";

test("persistent catalog singleton and interactive administrator-only switch", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async t => {
  const db = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(db.hostname, "127.0.0.1");
  // The destructive permission/role test applies only to a disposable scratch database.
  const direct = new URL(process.env.DIRECT_URL ?? "");
  assert.equal(direct.hostname, "127.0.0.1");
  assert.equal(direct.pathname, db.pathname);
  const owner = new Client({ connectionString: direct.toString() });
  await owner.connect();
  const [role] = await prisma.$queryRaw<{ current_user: string; rolsuper: boolean; rolbypassrls: boolean }[]>`SELECT current_user,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user`;
  assert.deepEqual(role, { current_user: "app_role", rolsuper: false, rolbypassrls: false });
  assert.deepEqual(await prisma.catalogSettings.findMany(), [{ id: 1, showProducts: false }]);
  const admin = await prisma.role.findUniqueOrThrow({ where: { name: "admin" } });
  const superadmin = await prisma.role.findUniqueOrThrow({ where: { name: "superadmin" } });
  const custom = await fixtureRole("catalog-settings-" + randomUUID(), ["dashboard.view", "roles.view", "roles.update", "products.view", "products.update"]);
  const [actor, second, nonadmin, inactive] = await Promise.all([fixtureUser([admin]), fixtureUser([superadmin]), fixtureUser([custom]), fixtureUser([admin], "inactive")]);
  let purges = 0, failPurge = false;
  const purge = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    assert.equal(req.url, "/api/revalidate");
    assert.equal(req.headers["x-revalidate-secret"], "synthetic-catalog-settings-secret");
    assert.deepEqual(JSON.parse(Buffer.concat(chunks).toString()), { tags: ["products"] });
    purges++;
    res.writeHead(failPurge ? 503 : 200).end("{}");
  }).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => purge.once("listening", resolve));
  const old = { origins: [...env.CORS_ORIGINS], site: env.PUBLIC_SITE_URL, secret: env.REVALIDATE_SECRET };
  const origin = "http://localhost:5173";
  env.CORS_ORIGINS.splice(0, env.CORS_ORIGINS.length, origin);
  env.PUBLIC_SITE_URL = "http://127.0.0.1:" + (purge.address() as AddressInfo).port;
  env.REVALIDATE_SECRET = "synthetic-catalog-settings-secret";
  let app: Server, base = "";
  async function start() {
    app = createApp().listen(0, "127.0.0.1");
    await new Promise<void>(resolve => app.once("listening", resolve));
    base = "http://127.0.0.1:" + (app.address() as AddressInfo).port + "/api/v1";
  }
  await start();
  t.after(async () => {
    await owner.query("GRANT SELECT, UPDATE (show_products) ON public.catalog_settings TO app_role");
    await prisma.catalogSettings.update({ where: { id: 1 }, data: { showProducts: false } });
    env.CORS_ORIGINS.splice(0, env.CORS_ORIGINS.length, ...old.origins);
    env.PUBLIC_SITE_URL = old.site; env.REVALIDATE_SECRET = old.secret;
    app.close(); purge.close(); await prisma.$disconnect(); await owner.end();
  });
  async function req(path: string, method = "GET", body?: unknown, token?: string, cookieOrigin?: string) {
    const r = await fetch(base + path, { method, headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? cookieOrigin === undefined ? { Authorization: "Bearer " + token } : { Cookie: "dx_session=" + token, Origin: cookieOrigin } : {}),
    }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null), cache: r.headers.get("cache-control") };
  }
  const publicPath = "/public/catalog-settings", adminPath = "/admin/catalog-settings";
  const tok = signSession(actor.user, true), secondTok = signSession(second.user, true);
  const current = async (expected:boolean) => {
    const response = await req(publicPath);
    assert.equal(response.status, 200); assert.equal(response.cache, "no-store");
    assert.deepEqual(response.body, { data: { showProducts: expected } });
    for (const token of [tok, secondTok]) assert.deepEqual((await req(adminPath, "GET", undefined, token)).body, response.body);
  };
  await current(false);
  assert.equal((await req(adminPath)).status, 401);
  assert.equal((await req(publicPath, "PUT", { showProducts: true }, tok)).status, 404);
  assert.equal((await req(adminPath, "PUT", { showProducts: true })).status, 401);
  for (const token of [actor.token, signSession(nonadmin.user, true), signSession(inactive.user, true)])
    assert.equal((await req(adminPath, "PUT", { showProducts: true }, token)).status, 403);
  assert.equal((await req(adminPath, "PUT", { showProducts: true }, tok, "https://untrusted.example.invalid")).status, 403);
  for (const bad of [{}, { showProducts: "true" }, { showProducts: 1 }, { showProducts: null }, { showProducts: true, id: 2 }])
    assert.equal((await req(adminPath, "PUT", bad, tok)).status, 400);
  assert.equal(purges, 0);
  await current(false);
  // No new singleton, deletion, or identity update from runtime.
  await assert.rejects(prisma.$executeRaw`INSERT INTO public.catalog_settings (id,show_products) VALUES (2,true)`);
  await assert.rejects(prisma.$executeRaw`DELETE FROM public.catalog_settings WHERE id=1`);
  await assert.rejects(prisma.$executeRaw`UPDATE public.catalog_settings SET id=2 WHERE id=1`);
  await assert.rejects(owner.query("INSERT INTO public.catalog_settings (id) VALUES (2)"));
  const grantRoles = await owner.query("SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated')");
  for (const {rolname} of grantRoles.rows) {
    const grants = await owner.query("SELECT has_table_privilege($1,'public.catalog_settings','SELECT') AS read, has_column_privilege($1,'public.catalog_settings','show_products','UPDATE') AS write", [rolname]);
    assert.deepEqual(grants.rows[0], { read:false, write:false });
  }
  const write = await req(adminPath, "PUT", { showProducts: true }, tok, origin);
  assert.equal(write.status, 200); assert.deepEqual(write.body, { data: { showProducts: true, publicCacheRefresh: "revalidated" } });
  await current(true);
  assert.equal(purges, 1);
  await new Promise<void>(resolve => app.close(()=>resolve()));
  await prisma.$disconnect();
  await start();
  await current(true);
  // A real database denial leaves the value unchanged, with no cache purge.
  await owner.query("REVOKE UPDATE (show_products) ON public.catalog_settings FROM app_role");
  assert.equal((await req(adminPath, "PUT", { showProducts: false }, secondTok)).status, 500);
  await owner.query("GRANT UPDATE (show_products) ON public.catalog_settings TO app_role");
  await current(true); assert.equal(purges, 1);
  failPurge = true;
  const hidden = await req(adminPath, "PUT", { showProducts: false }, secondTok);
  assert.equal(hidden.status, 200); assert.deepEqual(hidden.body, { data: { showProducts: false, publicCacheRefresh: "failed" } });
  await current(false);
  assert.equal(purges, 2);
  failPurge = false;
  assert.equal((await req(adminPath, "PUT", { showProducts: false }, tok)).status, 200);
  assert.equal(purges, 3);
  await current(false);
});
