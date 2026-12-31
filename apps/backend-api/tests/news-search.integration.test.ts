import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { newsListResponseSchema } from "@repo/shared-schema";

test("public search uses live title/summary and identical category/count filters", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async t => {
  assert.equal(new URL(process.env.DATABASE_URL ?? "").hostname, "127.0.0.1");
  const suffix = randomUUID().slice(0, 8);
  const phrase = `SearchNeedle${suffix}`;
  const a = await prisma.newsCategory.create({ data: { name: `Search ${suffix}`, slug: `search-${suffix}` } });
  const b = await prisma.newsCategory.create({ data: { name: `Sibling ${suffix}`, slug: `sibling-${suffix}` } });
  async function story(label: string, categoryId: bigint, title: string, metaDescription: string, published: boolean, date: string, deleted = false) {
    const root = await prisma.news.create({ data: {
      slug: `${label}-${suffix}`, title, metaDescription, categoryId,
      publicationStatus: published ? "PUBLISHED" : "DRAFT", publishedAt: published ? new Date(date) : null,
      deletedAt: deleted ? new Date(date) : null,
    } });
    await prisma.newsRevision.create({ data: {
      newsId: root.id, version: 1, status: published ? "APPROVED" : "DRAFT", baselineImport: published,
      title, metaDescription, categoryId,
    } });
    if (published) await prisma.news.update({ where: { id: root.id }, data: { liveRevisionVersion: 1 } });
    return root;
  }
  const summary = await story("summary", a.id, "Synthetic summary-only title", `Approved ${phrase}`, true, "2026-12-03T10:00:00Z");
  const title = await story("title", a.id, `Published ${phrase}`, "Unrelated summary", true, "2026-12-02T10:00:00Z");
  await story("sibling", b.id, "Sibling published title", phrase, true, "2026-12-04T10:00:00Z");
  await story("deleted", a.id, "Removed title", phrase, true, "2026-12-05T10:00:00Z", true);
  await story("draft", a.id, "Unpublished title", phrase, false, "2026-12-06T10:00:00Z");
  const privateEdit = await story("edited", a.id, "Approved unrelated story", "Unrelated live summary", true, "2026-12-07T10:00:00Z");
  await prisma.newsRevision.create({ data: { newsId: privateEdit.id, version: 2, status: "DRAFT", title: "Working copy", metaDescription: phrase, categoryId: a.id } });
  // The mutable root fields must not replace the approved revision in searches.
  await prisma.news.update({ where: { id: privateEdit.id }, data: { metaDescription: phrase } });
  const server = createApp().listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  t.after(async () => { server.close(); await prisma.$disconnect(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/public/news`;
  async function query(page: number, categoryId?: bigint, q = phrase) {
    const params = new URLSearchParams({ page: String(page), pageSize: "1", sortBy: "publishedAt", sortOrder: "desc", q });
    if (categoryId !== undefined) params.set("categoryId", categoryId.toString());
    const response = await fetch(`${base}?${params}`);
    assert.equal(response.status, 200);
    return newsListResponseSchema.parse(await response.json());
  }
  const first = await query(1, a.id, phrase.toLowerCase());
  const second = await query(2, a.id);
  const third = await query(3, a.id);
  assert.deepEqual([first.meta.total, second.meta.total, third.meta.total], [2, 2, 2]);
  assert.deepEqual(first.data.map(row => row.id), [summary.id.toString()]);
  assert.equal(first.data[0].title, "Synthetic summary-only title");
  assert.deepEqual(second.data.map(row => row.id), [title.id.toString()]);
  assert.deepEqual(third.data, []);
  assert.equal((await query(1)).meta.total, 3);
  const noMatches = await query(1, a.id, `NoSuchSearch${suffix}`);
  assert.equal(noMatches.meta.total, 0);
  assert.deepEqual(noMatches.data, []);
});
