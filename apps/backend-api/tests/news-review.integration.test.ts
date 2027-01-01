import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import bcrypt from "bcryptjs";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

test("human review promotes only the exact submitted revision", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async (t) => {
  assert.equal(new URL(process.env.DATABASE_URL ?? "").hostname, "127.0.0.1");
  const origin = "http://localhost:5173";
  const savedOrigins = [...env.CORS_ORIGINS];
  env.CORS_ORIGINS.splice(0, env.CORS_ORIGINS.length, origin);
  const api = createApp().listen(0, "127.0.0.1");
  await new Promise<void>(resolve => api.once("listening", resolve));
  const base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  const originalPublicUrl = env.PUBLIC_SITE_URL;
  const originalSecret = env.REVALIDATE_SECRET;
  let liveAtRefresh: number | null | undefined;
  let refreshedId: bigint | undefined;
  let notifyRefresh: (() => void) | undefined;
  let leadAtRefresh: bigint | null | undefined;
  let notifyLeadRefresh: (() => void) | undefined;
  const cache = createServer(async (req, res) => {
    try {
      assert.equal(req.url, "/api/revalidate");
      assert.equal(req.headers["x-revalidate-secret"], "test-review-cache-secret-fixture-only");
      const body = [];
      for await (const chunk of req) body.push(chunk);
      assert.deepEqual(JSON.parse(Buffer.concat(body).toString()), { tags: ["news"] });
      if (refreshedId) {
        const row = await prisma.news.findUniqueOrThrow({ where: { id: refreshedId } });
        liveAtRefresh = row.liveRevisionVersion;
      }
      if (notifyLeadRefresh) {
        leadAtRefresh = (await prisma.homepageLead.findUnique({ where: { id: 1 } }))?.newsId ?? null;
        notifyLeadRefresh();
        notifyLeadRefresh = undefined;
      }
      res.writeHead(200).end();
      notifyRefresh?.();
    } catch {
      res.writeHead(500).end();
    }
  }).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => cache.once("listening", resolve));
  env.PUBLIC_SITE_URL = `http://127.0.0.1:${(cache.address() as AddressInfo).port}`;
  env.REVALIDATE_SECRET = "test-review-cache-secret-fixture-only";
  t.after(async () => {
    env.PUBLIC_SITE_URL = originalPublicUrl;
    env.REVALIDATE_SECRET = originalSecret;
    env.CORS_ORIGINS.splice(0, env.CORS_ORIGINS.length, ...savedOrigins);
    api.close();
    cache.close();
    await prisma.$disconnect();
  });

  const password = "correct1horse";
  const passwordHash = await bcrypt.hash(password, 4);
  const request = async (path: string, method = "GET", data?: unknown, cookie?: string, bearer?: string) => {
    const response = await fetch(base + path, {
      method,
      headers: {
        Origin: origin,
        ...(data ? { "Content-Type": "application/json" } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    return { status: response.status, body: await response.json() as any, cookies: response.headers.getSetCookie() };
  };

  const suffix = randomUUID().slice(0, 8);
  await prisma.homepageLead.deleteMany({});
  const reporterRole = await fixtureRole(`review_reporter_${suffix}`, ["news.view", "news.create", "news.update"]);
  const publishingRole = await prisma.role.findUniqueOrThrow({ where: { name: "publishing_editor" } });
  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: "admin" } });
  const reporter = await fixtureUser([reporterRole]);
  const editor = await fixtureUser([publishingRole]);
  const admin = await fixtureUser([adminRole]);
  const disabled = await fixtureUser([publishingRole]);
  async function login(user: typeof reporter.user) {
    await prisma.user.update({
      where: { id: user.id }, data: { passwordHash, emailVerifiedAt: new Date() },
    });
    const result = await request("/api/v1/auth/login", "POST", { email: user.email, password });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    const cookie = result.cookies.find(value => value.startsWith("dx_session="));
    assert.ok(cookie);
    return cookie.split(";")[0];
  }
  const reporterCookie = await login(reporter.user);
  const editorCookie = await login(editor.user);
  const adminCookie = await login(admin.user);
  const disabledCookie = await login(disabled.user);
  await prisma.userProfile.update({ where: { userId: disabled.user.id }, data: { isEnabled: false } });

  const category = await prisma.newsCategory.create({ data: { name: `Review ${suffix}`, slug: `review-${suffix}` } });
  const stories = "/api/v1/admin/news";
  const payload = {
    title: `Review ${suffix}`, author: "Synthetic author", categoryId: String(category.id),
    content: "<p>First approved copy</p>", metaDescription: "Original description",
    thumbnailUrl: "https://example.test/cover.jpg", thumbnailAltText: "A synthetic cover image",
  };
  const created = await request(stories, "POST", payload, reporterCookie);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = created.body.data.id as string;
  const path = `${stories}/${id}`;
  const publicPath = `/api/v1/public/news/${id}`;
  const review = (action: string, version: number, cookie = editorCookie, extra = {}) =>
    request(`${path}/${action}`, "POST", { newsId: id, version, ...extra }, cookie);
  assert.equal((await request(publicPath)).status, 404);
  assert.equal((await request(path, "GET", undefined, editorCookie)).body.data.liveSnapshot, null);
  assert.equal((await review("submit", 1, reporterCookie)).status, 200);
  const queue = await request(`${stories}?reviewState=SUBMITTED&q=${encodeURIComponent(payload.title)}`, "GET", undefined, editorCookie);
  assert.equal(queue.body.meta.reviewCounts.SUBMITTED, 1);
  assert.equal(queue.body.meta.total, 1);
  assert.equal((await review("approve", 1, reporterCookie)).status, 403);
  assert.equal((await review("approve", 1, adminCookie)).status, 403);
  assert.ok([401, 403].includes((await review("approve", 1, disabledCookie)).status));
  assert.equal((await request(`${path}/approve`, "POST", { newsId: id, version: 1 }, undefined, editor.token)).status, 403);
  assert.equal((await review("approve", 1, `dx_session=${editor.token}`)).status, 403);
  assert.equal((await review("approve", 1, editorCookie, { actorId: reporter.user.id })).status, 400);
  const other = await request(stories, "POST", { title: "Other story" }, reporterCookie);
  assert.equal((await review("approve", 1, editorCookie, { newsId: other.body.data.id })).status, 409);
  assert.equal((await review("return", 1, editorCookie, { reason: " " })).status, 400);
  const returned = await review("return", 1, editorCookie, { reason: "Add a source explanation." });
  assert.equal(returned.status, 200);
  assert.equal(returned.body.data.reviewReason, "Add a source explanation.");
  assert.equal((await review("approve", 1)).status, 409);
  assert.equal((await review("submit", 1, reporterCookie)).status, 409);
  assert.equal((await request(path, "PATCH", { expectedRevisionVersion: 1, content: "<p>Revised copy</p>" }, reporterCookie)).status, 200);
  assert.equal((await review("submit", 2, reporterCookie)).status, 200);
  assert.equal((await review("approve", 1)).status, 409);
  assert.equal((await request(publicPath)).status, 404);

  refreshedId = BigInt(id);
  const revalidated = new Promise<void>(resolve => { notifyRefresh = resolve; });
  const approved = await review("approve", 2);
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  await Promise.race([revalidated, new Promise((_, reject) => {
    const timer = setTimeout(() => reject(new Error("Missing committed cache refresh")), 2500);
    timer.unref();
  })]);
  assert.equal(liveAtRefresh, 2);
  const firstPublic = (await request(publicPath)).body.data;
  assert.equal(firstPublic.content, "<p>Revised copy</p>");
  assert.equal(firstPublic.metaDescription, payload.metaDescription);
  assert.equal(firstPublic.thumbnailUrl, payload.thumbnailUrl);
  assert.equal(firstPublic.thumbnailAltText, payload.thumbnailAltText);
  assert.equal(firstPublic.liveSnapshot, undefined, "public projection does not include editorial comparison");
  assert.equal(approved.body.data.liveSnapshot.version, 2);
  assert.equal(approved.body.data.liveSnapshot.content, firstPublic.content);
  const publicListItem = (await request(`/api/v1/public/news?categoryId=${category.id}`)).body.data.find((item: {id:string})=>item.id===id);
  assert.equal(publicListItem.thumbnailAltText,payload.thumbnailAltText,"public card alt text is projected from approved revision");
  assert.ok(firstPublic.publishedAt);
  assert.equal(firstPublic.updatedAt, approved.body.data.updatedAt);
  assert.deepEqual((await request(`/api/v1/public/news/slug/${encodeURIComponent(firstPublic.slug)}`)).body.data, firstPublic);
  assert.equal((await review("approve", 2)).status, 409);
  for (const method of ["PUT", "PATCH"]) {
    assert.equal((await request(path, method, { publicationStatus: "PUBLISHED", expectedRevisionVersion: 2 }, editorCookie)).status, 403);
  }
  const decisions = await prisma.newsReviewDecision.findMany({ where: { newsId: BigInt(id) }, orderBy: { version: "asc" } });
  assert.deepEqual(decisions.map(({ version, outcome, actorId }) => [version, outcome, actorId]), [
    [1, "RETURNED", editor.user.id], [2, "APPROVED", editor.user.id],
  ]);
  assert.ok(decisions.every(decision => decision.decidedAt instanceof Date));
  await assert.rejects(prisma.newsReviewDecision.deleteMany({ where: { newsId: BigInt(id) } }));

  assert.equal((await request(path, "PATCH", { expectedRevisionVersion: 2, title: "Reviewed correction" }, reporterCookie)).status, 200);
  assert.equal((await review("submit", 3, reporterCookie)).status, 200);
  const comparison = (await request(path, "GET", undefined, editorCookie)).body.data;
  assert.equal(comparison.revisionVersion, 3);
  assert.equal(comparison.title, "Reviewed correction");
  assert.equal(comparison.liveSnapshot.version, 2);
  assert.equal(comparison.liveSnapshot.title, firstPublic.title);
  assert.equal(comparison.liveSnapshot.content, firstPublic.content);
  assert.equal(comparison.liveSnapshot.thumbnailAltText, payload.thumbnailAltText);
  assert.equal(comparison.liveSnapshot.category.name, category.name);
  const submittedRows = (await request(`${stories}?reviewState=SUBMITTED&q=${encodeURIComponent("Reviewed correction")}`, "GET", undefined, editorCookie)).body.data;
  assert.equal(submittedRows[0]?.liveSnapshot, undefined, "comparison only appears in staff detail");
  assert.deepEqual((await request(publicPath)).body.data, firstPublic);
  const [racedApproval, racedSave] = await Promise.all([
    review("approve", 3),
    request(path, "PATCH", { expectedRevisionVersion: 3, title: "Unreviewed concurrent text" }, reporterCookie),
  ]);
  assert.equal(racedSave.status, 200);
  assert.ok([200, 409].includes(racedApproval.status));
  const afterRace = (await request(publicPath)).body.data;
  assert.equal(afterRace.title, racedApproval.status === 200 ? "Reviewed correction" : payload.title);
  assert.equal(afterRace.publishedAt, firstPublic.publishedAt);
  const liveVersion = (await prisma.news.findUniqueOrThrow({ where: { id: BigInt(id) } })).liveRevisionVersion!;
  const liveRevision = await prisma.newsRevision.findUniqueOrThrow({ where: { newsId_version: { newsId: BigInt(id), version: liveVersion } } });
  // Use the stored UTC instant as the independent oracle. A raw Prisma
  // Date from an unpinned non-UTC connection can misinterpret the wall clock.
  const [{ updatedMs }] = await prisma.$queryRaw<{ updatedMs: number }[]>`
    SELECT (extract(epoch FROM updated_at)*1000)::double precision AS "updatedMs"
    FROM public.news_revisions WHERE news_id=${BigInt(id)} AND version=${liveVersion}
  `;
  assert.equal(afterRace.updatedAt, new Date(updatedMs).toISOString());
  assert.equal(afterRace.metaDescription, liveRevision.metaDescription);
  assert.deepEqual((await request(`/api/v1/public/news/slug/${encodeURIComponent(afterRace.slug)}`)).body.data, afterRace);
  assert.equal((await request(path, "GET", undefined, editorCookie)).body.data.title, "Unreviewed concurrent text");
  assert.equal((await review("approve", 3)).status, 409);

  const invalid = await request(stories, "POST", { ...payload, content: "<p>&nbsp;<br></p>" }, reporterCookie);
  const invalidId = invalid.body.data.id;
  const invalidPath = `${stories}/${invalidId}`;
  assert.equal((await request(invalidPath + "/submit", "POST", { newsId: invalidId, version: 1 }, reporterCookie)).status, 200);
  assert.equal((await request(invalidPath + "/approve", "POST", { newsId: invalidId, version: 1 }, editorCookie)).status, 400);
  assert.equal((await request(`/api/v1/public/news/${invalidId}`)).status, 404);
  assert.equal(await prisma.newsReviewDecision.count({ where: { newsId: BigInt(invalidId) } }), 0);

  const incomplete = await request(stories, "POST", { ...payload, thumbnailAltText: null }, reporterCookie);
  const incompleteId = incomplete.body.data.id;
  const incompletePath = `${stories}/${incompleteId}`;
  assert.equal((await request(incompletePath + "/submit", "POST", { newsId: incompleteId, version: 1 }, reporterCookie)).status, 400);
  assert.equal((await prisma.newsRevision.findUniqueOrThrow({where:{newsId_version:{newsId:BigInt(incompleteId),version:1}}})).status,"DRAFT");
  // A pre-existing submission from before the strengthened submission gate
  // must still be rejected at approval.
  await prisma.newsRevision.update({where:{newsId_version:{newsId:BigInt(incompleteId),version:1}},data:{status:"SUBMITTED"}});
  assert.equal((await request(incompletePath + "/approve", "POST", { newsId: incompleteId, version: 1 }, editorCookie)).status, 400);

  const sectionRetired = await request(stories, "POST", payload, reporterCookie);
  const retiredId = sectionRetired.body.data.id;
  const retiredPath = `${stories}/${retiredId}`;
  assert.equal((await request(retiredPath + "/submit", "POST", { newsId: retiredId, version: 1 }, reporterCookie)).status, 200);
  await prisma.newsCategory.update({ where: { id: category.id }, data: { status: false } });
  assert.equal((await request(retiredPath + "/approve", "POST", { newsId: retiredId, version: 1 }, editorCookie)).status, 400);
  assert.equal((await request(`/api/v1/public/news/${retiredId}`)).status, 404);
  await prisma.newsCategory.update({ where: { id: category.id }, data: { status: true } });

  // Local synthetic registry row: the review fixture is not an upload/provider test.
  const photoAsset=await prisma.mediaAsset.create({data:{provider:"fixture",publicId:"review-photo-"+suffix,resourceType:"image",
    url:"https://example.test/review-photo-"+suffix+".jpg",format:"jpg",byteSize:128,verified:true,verifiedBy:reporter.user.id}});
  const gallery = [{ url: photoAsset.url, caption: "A field", altText: "An open field", credit: "Synthetic photographer" }];
  const photo = await request(stories, "POST", { ...payload, content: null, gallery }, reporterCookie);
  assert.equal(photo.status, 201);
  const photoId = photo.body.data.id;
  const photoPath = `${stories}/${photoId}`;
  assert.equal((await request(photoPath + "/submit", "POST", { newsId: photoId, version: 1 }, reporterCookie)).status, 200);
  assert.equal((await request(photoPath + "/approve", "POST", { newsId: photoId, version: 1 }, editorCookie)).status, 200);
  assert.deepEqual((await request(`/api/v1/public/news/${photoId}`)).body.data.gallery, gallery.map((entry,position)=>({...entry,position})));

  const leadPath = "/api/v1/public/news/lead";
  const adminLeadPath = "/api/v1/admin/news/lead";
  assert.equal((await request(leadPath)).body.data, null);
  const leadRefresh = new Promise<void>(resolve => { notifyLeadRefresh = resolve; });
  const selectedPhoto = await request(adminLeadPath, "POST", { newsId: photoId }, editorCookie);
  assert.equal(selectedPhoto.status, 200, JSON.stringify(selectedPhoto.body));
  await Promise.race([leadRefresh, new Promise((_, reject) => {
    const timer = setTimeout(() => reject(new Error("Missing homepage lead cache refresh")), 2500);
    timer.unref();
  })]);
  assert.equal(leadAtRefresh, BigInt(photoId), "cache refresh observes the committed lead");
  assert.equal(selectedPhoto.body.data.id, photoId);
  assert.equal(selectedPhoto.body.data.reviewState, undefined);
  assert.equal(selectedPhoto.body.data.revisionVersion, undefined);
  assert.equal((await request(leadPath)).body.data.id, photoId);
  // Candidate selection reads the approved public title. Withdrawal after
  // selection must reject placement without modifying the prior lead.
  const candidate = await request(stories, "POST", { ...payload, title: "Stale lead candidate" }, reporterCookie);
  const candidateId = candidate.body.data.id as string;
  const candidatePath = `${stories}/${candidateId}`;
  assert.equal((await request(candidatePath + "/submit", "POST", { newsId: candidateId, version: 1 }, reporterCookie)).status, 200);
  assert.equal((await request(candidatePath + "/approve", "POST", { newsId: candidateId, version: 1 }, editorCookie)).status, 200);
  const candidates = await request("/api/v1/public/news?q=Stale%20lead%20candidate");
  assert.equal(candidates.body.data[0].id, candidateId);
  await prisma.news.update({ where: { id: BigInt(candidateId) }, data: { publicationStatus: "DRAFT", liveRevisionVersion: null } });
  assert.equal((await request(adminLeadPath, "POST", { newsId: candidateId }, editorCookie)).status, 409);
  assert.equal((await request(adminLeadPath, "GET", undefined, reporterCookie)).body.data.id, photoId);
  assert.equal((await request(leadPath)).body.data.id, photoId);

  assert.equal((await request(adminLeadPath, "POST", { newsId: photoId }, reporterCookie)).status, 403);
  assert.equal((await request(adminLeadPath, "DELETE", undefined, reporterCookie)).status, 403);
  assert.equal((await request(adminLeadPath, "POST", { newsId: photoId }, adminCookie)).status, 403);
  assert.equal((await request(adminLeadPath, "POST", { newsId: photoId }, undefined, editor.token)).status, 403);
  assert.ok([401, 403].includes((await request(adminLeadPath, "POST", { newsId: photoId }, disabledCookie)).status));
  const privateDraft = await request(stories, "POST", { title: `Private lead ${suffix}` }, reporterCookie);
  assert.equal(privateDraft.status, 201);
  const privateDraftId = privateDraft.body.data.id as string;
  // Dashboard previews and the linked admin list must agree on totals even
  // when there are multiple pages, using identical state/date filters.
  const createdFrom = new Date(Date.now() - 86_400_000).toISOString();
  for (const filters of [
    { publicationStatus: "DRAFT", sortBy: "createdAt" },
    { reviewState: "SUBMITTED", sortBy: "updatedAt" },
    { publicationStatus: "PUBLISHED", sortBy: "publishedAt" },
  ]) {
    const query = new URLSearchParams({ ...filters, createdFrom, sortOrder: "desc" });
    const full = await request(`${stories}?${query}&pageSize=100`, "GET", undefined, editorCookie);
    assert.equal(full.status, 200);
    assert.ok(full.body.meta.total >= 2, "multiple pages are required for this fixture");
    const first = await request(`${stories}?${query}&pageSize=1&page=1`, "GET", undefined, editorCookie);
    const second = await request(`${stories}?${query}&pageSize=1&page=2`, "GET", undefined, editorCookie);
    for (const response of [first, second]) {
      assert.equal(response.status, 200);
      assert.equal(response.body.meta.total, full.body.meta.total);
      assert.equal(response.body.data.length, 1);
    }
    assert.deepEqual([first.body.data[0].id, second.body.data[0].id], full.body.data.slice(0, 2).map((row: { id: string }) => row.id));
  }

  assert.equal((await request(adminLeadPath, "POST", { newsId: privateDraftId }, editorCookie)).status, 409);
  assert.equal((await request(adminLeadPath, "POST", { newsId: "999999999999999999" }, editorCookie)).status, 409);
  assert.equal((await request(adminLeadPath, "POST", { newsId: "999999999999999999999999" }, editorCookie)).status, 400);
  const withdrawnLead = await prisma.news.update({
    where: { id: BigInt(photoId) }, data: { publicationStatus: "DRAFT", liveRevisionVersion: null },
  });
  assert.equal(withdrawnLead.publicationStatus, "DRAFT");
  assert.equal((await request(leadPath)).body.data, null);
  assert.equal((await request(adminLeadPath, "POST", { newsId: photoId }, editorCookie)).status, 409);
  const replacement = await request(adminLeadPath, "POST", { newsId: id }, editorCookie);
  assert.equal(replacement.status, 200);
  assert.equal(replacement.body.data.id, id);
  await prisma.news.update({ where: { id: BigInt(id) }, data: { deletedAt: new Date() } });
  assert.equal((await request(leadPath)).body.data, null);
  assert.equal((await request(adminLeadPath, "POST", { newsId: id }, editorCookie)).status, 409);
  const clearRefresh = new Promise<void>(resolve => { notifyLeadRefresh = resolve; });
  assert.equal((await request(adminLeadPath, "DELETE", undefined, editorCookie)).status, 200);
  await Promise.race([clearRefresh, new Promise((_, reject) => {
    const timer = setTimeout(() => reject(new Error("Missing homepage lead clear cache refresh")), 2500);
    timer.unref();
  })]);
  assert.equal(leadAtRefresh, null, "clear refresh observes the committed empty selection");
  assert.equal((await request(leadPath)).body.data, null);
});
