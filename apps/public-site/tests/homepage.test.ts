import assert from "node:assert/strict";
import { test } from "node:test";
import type { NewsDto, NewsListItemDto } from "@repo/shared-schema";
import { loadHomepageNews, loadOptionalProducts, resolveHomepageStories } from "../src/lib/homepage";

function story(
  id: string,
  publishedAt: string,
  changes: Partial<NewsListItemDto> = {},
): NewsListItemDto {
  return {
    id,
    categoryId: null,
    category: null,
    title: `Story ${id}`,
    author: null,
    excerpt: `Summary ${id}`,
    thumbnailUrl: null,
    metaDescription: `Summary ${id}`,
    slug: `story-${id}`,
    publicationStatus: "PUBLISHED",
    publishedAt,
    createdAt: publishedAt,
    updatedAt: publishedAt,
    deletedAt: null,
    ...changes,
  };
}

function lead(value: NewsListItemDto): NewsDto {
  return value as unknown as NewsDto;
}

test("homepage distinguishes empty news from a feed outage", async () => {
  const empty = await loadHomepageNews({ getLead: async () => null, getFeed: async () => [] });
  assert.deepEqual(empty, { state: "empty", lead: null, latest: [] });

  const outage = await loadHomepageNews({
    getLead: async () => null,
    getFeed: async () => { throw new Error("synthetic outage"); },
  });
  assert.equal(outage.state, "error");
  assert.equal(outage.lead, null);
});

test("one live story becomes the fallback lead with no duplicate latest card", () => {
  const result = resolveHomepageStories(null, [story("1", "2026-01-01T00:00:00.000Z")]);
  assert.equal(result.lead?.title, "Story 1");
  assert.deepEqual(result.latest, []);
});

test("many stories use publication date then numeric ID and remove lead duplication", () => {
  const feed = [
    story("2", "2026-01-02T00:00:00.000Z"),
    story("7", "2026-01-03T00:00:00.000Z"),
    story("8", "2026-01-03T00:00:00.000Z"),
    story("3", "2026-01-01T00:00:00.000Z"),
    story("8", "2026-01-01T00:00:00.000Z", { title: "Older duplicate ID" }),
  ];
  const fallback = resolveHomepageStories(null, feed);
  assert.equal(fallback.lead?.title, "Story 8");
  assert.deepEqual(fallback.latest.map((item) => item.title), ["Story 7", "Story 2", "Story 3"]);
  assert.equal(new Set([fallback.lead?.href, ...fallback.latest.map((item) => item.href)]).size, 4);

  const explicit = resolveHomepageStories(lead(feed[0]), feed);
  assert.equal(explicit.lead?.title, "Story 2");
  assert.deepEqual(explicit.latest.map((item) => item.title), ["Story 8", "Story 7", "Story 3"]);
  assert.equal(new Set([explicit.lead?.href, ...explicit.latest.map((item) => item.href)]).size, 4);
});

test("withdrawn or deleted lead falls back to the newest remaining live story", () => {
  const feed = [
    story("5", "2026-01-05T00:00:00.000Z"),
    story("6", "2026-01-04T00:00:00.000Z"),
  ];
  for (const unavailable of [
    story("9", "2026-02-01T00:00:00.000Z", { publicationStatus: "DRAFT" }),
    story("10", "2026-02-01T00:00:00.000Z", { deletedAt: "2026-02-02T00:00:00.000Z" }),
  ]) {
    assert.equal(resolveHomepageStories(unavailable, feed).lead?.title, "Story 5");
  }
});

test("lead lookup failure falls back to feed; feed failure stays an error", async () => {
  const item = story("4", "2026-01-04T00:00:00.000Z");
  const fallback = await loadHomepageNews({
    getLead: async () => { throw new Error("lead endpoint unavailable"); },
    getFeed: async () => [item],
  });
  assert.equal(fallback.state, "ready");
  assert.equal(fallback.lead?.title, "Story 4");

  const failedFeed = await loadHomepageNews({
    getLead: async () => lead(item),
    getFeed: async () => { throw new Error("feed endpoint unavailable"); },
  });
  assert.equal(failedFeed.state, "error");
  assert.equal(failedFeed.lead?.title, "Story 4");
  assert.deepEqual(failedFeed.latest, []);
});

test("optional catalog skips requests when hidden and catalog failure stays local", async () => {
  let calls = 0;
  assert.equal(await loadOptionalProducts(false, async () => { calls += 1; return ["product"]; }), null);
  assert.equal(calls, 0);
  assert.deepEqual(await loadOptionalProducts(true, async () => { calls += 1; return ["product"]; }), ["product"]);
  assert.equal(calls, 1);
  assert.equal(await loadOptionalProducts(true, async () => { throw new Error("catalog outage"); }), null);
});


test("each refreshed homepage resolves replacement, clear and withdrawal without duplicate cards", async () => {
  const feed = [story("11", "2026-01-03T00:00:00.000Z"), story("12", "2026-01-02T00:00:00.000Z"), story("13", "2026-01-01T00:00:00.000Z")];
  let selected: NewsDto | null = lead(feed[1]);
  const fetchers = { getLead: async () => selected, getFeed: async () => feed };
  const original = await loadHomepageNews(fetchers);
  assert.equal(original.lead?.title, "Story 12");
  selected = lead(feed[2]);
  const replaced = await loadHomepageNews(fetchers);
  assert.equal(replaced.lead?.title, "Story 13");
  assert.ok(replaced.latest.every(item => item.href !== replaced.lead?.href));
  selected = null;
  assert.equal((await loadHomepageNews(fetchers)).lead?.title, "Story 11");
  selected = lead({ ...feed[2], publicationStatus: "DRAFT" });
  assert.equal((await loadHomepageNews(fetchers)).lead?.title, "Story 11");
});


test("homepage uses bounded list excerpt; explicit detail lead has a bounded sanitized fallback", () => {
  const item=story("11","2026-01-01T00:00:00.000Z",{excerpt:"Legacy body excerpt",metaDescription:null});
  assert.equal(resolveHomepageStories(null,[item]).lead?.excerpt,"Legacy body excerpt");
  const { excerpt: _unused, ...detailBase }=item;
  const detail={...detailBase,content:"<p>"+"x".repeat(600)+"</p>",thumbnailPublicId:null,gallery:[]} as NewsDto;
  assert.equal(resolveHomepageStories(detail,[]).lead?.excerpt.length,320);
});
