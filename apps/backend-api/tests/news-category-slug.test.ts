import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { newsCategorySlugBase, newsCategoriesService } from "../src/modules/v1/news-categories/news-categories.service";
import { newsCategoryDtoSchema, newsCategoryListResponseSchema } from "@repo/shared-schema";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

test("section slug normalization matches migration rules", () => {
  assert.equal(newsCategorySlugBase("  Café & News  "), "cafe-news");
  assert.equal(newsCategorySlugBase("Café--News"), "cafe-news");
  assert.equal(newsCategorySlugBase("!!!"), "section");
  assert.equal(newsCategorySlugBase("ﬃ".repeat(48)), "ffi".repeat(20));
  assert.equal(newsCategorySlugBase("１２３"), "123");
});

test("stable public section links, unique reservations and legacy numeric IDs", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async t => {
  assert.equal(new URL(process.env.DATABASE_URL ?? "").hostname, "127.0.0.1");
  const roles = await prisma.$queryRaw<{ rolsuper: boolean; rolbypassrls: boolean }[]>`SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`;
  assert.deepEqual(roles, [{ rolsuper: false, rolbypassrls: false }]);
  const suffix = randomUUID().slice(0, 8);
  const role = await fixtureRole(`section_${suffix}`, ["news_categories.view", "news_categories.create", "news_categories.update", "news_categories.delete"]);
  const { token } = await fixtureUser([role]);
  const api = createApp().listen(0, "127.0.0.1");
  await new Promise<void>(resolve => api.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  t.after(async () => { api.close(); await prisma.$disconnect(); });
  const admin = "/api/v1/admin/news/categories";
  const pub = "/api/v1/public/news-categories";
  async function request(path: string, method = "GET", body?: unknown, auth = false) {
    const res = await fetch(baseUrl + path, {
      method,
      headers: { ...(auth ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() as any };
  }
  const [a, b] = await Promise.all([
    newsCategoriesService.create({ name: `Café ${suffix}` }),
    newsCategoriesService.create({ name: `Cafe--${suffix}` }),
  ]);
  const base = `cafe-${suffix}`;
  assert.deepEqual([a.slug, b.slug].sort(), [base, `${base}-2`]);
  const first = a.slug === base ? a : b;
  const second = a.slug === base ? b : a;
  assert.equal((await request(`${pub}/${first.slug}`)).status, 200);
  const detail = await request(`${pub}/${first.slug}`);
  assert.equal(newsCategoryDtoSchema.parse(detail.body.data).id, first.id.toString());
  const listed = await request(`${pub}?q=${suffix}`);
  assert.equal(listed.status, 200);
  assert.deepEqual(newsCategoryListResponseSchema.parse(listed.body).data.map(x=>x.slug).sort(), [base, `${base}-2`]);
  const rename = await request(`${admin}/${first.id}`, "PATCH", { name: `Renamed ${suffix}` }, true);
  assert.equal(rename.status, 200, JSON.stringify(rename.body));
  assert.equal(rename.body.data.slug, first.slug);
  assert.equal((await request(`${pub}/${first.slug}`)).body.data.name, `Renamed ${suffix}`);
  assert.equal((await request(`${pub}/renamed-${suffix}`)).status, 404);
  assert.equal((await request(`${admin}/${first.id}`, "GET", undefined, true)).body.data.slug, first.slug);
  const options = await request(`${admin}/options?q=${suffix}`, "GET", undefined, true);
  assert.equal(options.status, 200);
  assert.ok(options.body.data.some((x: any) => x.id === first.id.toString() && x.slug === first.slug));
  // A conflicting literal suffix must also be reserved globally.
  const literal = await newsCategoriesService.create({ name: `Cafe ${suffix} 2` });
  assert.equal(literal.slug, `${base}-2-2`);
  assert.equal((await request(`${admin}/${first.id}`, "DELETE", undefined, true)).status, 200);
  assert.equal((await request(`${pub}/${first.slug}`)).status, 404);
  const replacement = await newsCategoriesService.create({ name: `Cafe ${suffix}!` });
  assert.equal(replacement.slug, `${base}-3`);
  assert.equal((await request(`${admin}/${second.id}`, "PATCH", { status: false }, true)).status, 200);
  assert.equal((await request(`${pub}/${second.slug}`)).status, 404);
  assert.equal((await request(`${pub}?q=${suffix}`)).body.data.some((x: any) => x.slug === second.slug || x.slug === first.slug), false);
  assert.equal((await request(`${pub}/NOT-A-SLUG`)).status, 404);
  assert.equal((await request(admin, "POST", { name: replacement.name }, true)).status, 409);
  assert.equal((await request(admin, "POST", { name: "Unauthorized" })).status, 401);
  await assert.rejects(prisma.newsCategory.create({ data: { name: `Duplicate ${suffix}`, slug: first.slug } }), (error: any) => error.code === "P2002");
});
