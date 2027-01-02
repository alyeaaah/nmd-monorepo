import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { newsListResponseSchema, publicNewsListQuerySchema } from "@repo/shared-schema";

test("public visual format rejects invalid and combined search filters", () => {
  assert.equal(publicNewsListQuerySchema.safeParse({ mediaFormat: "gallery" }).success, true);
  assert.equal(publicNewsListQuerySchema.safeParse({ mediaFormat: "gallery", categoryId: "1" }).success, true);
  assert.equal(publicNewsListQuerySchema.safeParse({ mediaFormat: "unknown" }).success, false);
  assert.equal(publicNewsListQuerySchema.safeParse({ mediaFormat: "gallery", q: "photo" }).success, false);
  assert.equal(publicNewsListQuerySchema.safeParse({ mediaFormat: "gallery", page: 10001 }).success, false);
});

test("visual list filters approved live gallery before pagination and projects only flags", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async t => {
  assert.equal(new URL(process.env.DATABASE_URL ?? "").hostname, "127.0.0.1");
  const { prisma } = await import("../src/config/prisma");
  const { createApp } = await import("../src/app");
  const [runtime] = await prisma.$queryRaw<{ current_user: string; rolsuper: boolean; rolbypassrls: boolean }[]>`SELECT current_user,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user`;
  assert.deepEqual(runtime, { current_user: "app_role", rolsuper: false, rolbypassrls: false });
  const suffix = randomUUID().slice(0, 8);
  const category = await prisma.newsCategory.create({ data: { name: "Visual " + suffix, slug: "visual-" + suffix } });
  const gallery = [{ position: 0, url: "https://fixture.invalid/photo.png", altText: "Synthetic photograph", caption: "Caption", credit: "Fixture" }];
  const story = async (label: string, day: number, published: boolean, hasGallery: boolean, deleted = false) => {
    const title = "VisualNeedle" + suffix + " " + label;
    const date = new Date(Date.UTC(2026, 11, day));
    const news = await prisma.news.create({ data: { title, slug: label + "-" + suffix, categoryId: category.id, publicationStatus: published ? "PUBLISHED" : "DRAFT", publishedAt: published ? date : null, deletedAt: deleted ? date : null } });
    await prisma.newsRevision.create({ data: { newsId: news.id, version: 1, status: published ? "APPROVED" : "DRAFT", baselineImport: published, title, categoryId: category.id, gallery: hasGallery ? gallery : [] } });
    if (published && !deleted) await prisma.news.update({ where: { id: news.id }, data: { liveRevisionVersion: 1 } });
    return news;
  };
  const older = await story("older-gallery", 1, true, true);
  const newer = await story("newer-gallery", 2, true, true);
  const normal = await story("not-gallery", 3, true, false);
  await story("draft-gallery", 4, false, true);
  await story("deleted-gallery", 5, true, true, true);
  const edited = await story("private-gallery", 6, true, false);
  await prisma.newsRevision.create({ data: { newsId: edited.id, version: 2, status: "DRAFT", title: "private fixture", categoryId: category.id, gallery } });
  await prisma.newsRevision.create({ data: { newsId: newer.id, version: 2, status: "DRAFT", title: "unpublished removal", categoryId: category.id, gallery: [] } });
  const withdrawn = await story("withdrawn-gallery", 7, true, true);
  await prisma.news.update({ where: { id: withdrawn.id }, data: { publicationStatus: "DRAFT", liveRevisionVersion: null } });
  const server = createApp().listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  t.after(async () => { server.close(); await prisma.$disconnect(); });
  const base = "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api/v1/public/news";
  const query = async (params: Record<string,string>) => {
    const res = await fetch(base + "?" + new URLSearchParams({categoryId:String(category.id),sortBy:"publishedAt",sortOrder:"desc",...params}));
    assert.equal(res.status,200);
    const raw = await res.json() as {data:Record<string,unknown>[]};
    for (const item of raw.data) {
      assert.equal("gallery" in item || "video" in item || "revisionVersion" in item || "reviewState" in item, false);
      assert.equal(typeof item.hasGallery, "boolean");
    }
    return newsListResponseSchema.parse(raw);
  };
  const first = await query({mediaFormat:"gallery",page:"1",pageSize:"1"});
  const second = await query({mediaFormat:"gallery",page:"2",pageSize:"1"});
  const third = await query({mediaFormat:"gallery",page:"3",pageSize:"1"});
  assert.deepEqual([first.meta.total,second.meta.total,third.meta.total],[2,2,2]);
  assert.deepEqual(first.data.map(row=>[row.id,row.hasGallery]),[[String(newer.id),true]]);
  assert.deepEqual(second.data.map(row=>[row.id,row.hasGallery]),[[String(older.id),true]]);
  assert.deepEqual(third.data,[]);
  const ordinary = await query({pageSize:"10"});
  assert.equal(ordinary.data.find(row=>row.id===String(normal.id))?.hasGallery,false);
  assert.equal(ordinary.data.find(row=>row.id===String(edited.id))?.hasGallery,false);
  const found = await query({q:"VisualNeedle"+suffix,pageSize:"10"});
  assert.equal(found.data.find(row=>row.id===String(newer.id))?.hasGallery,true);
  for (const params of ["mediaFormat=unknown","mediaFormat=gallery&q=photo"]) assert.equal((await fetch(base+"?"+params)).status,400);
});
