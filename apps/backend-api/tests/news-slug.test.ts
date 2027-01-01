import assert from "node:assert/strict";
import { test } from "node:test";
import { slugify } from "../src/modules/v1/news/news.service";

test("slugify produces stable, URL-safe slugs", () => {
  assert.equal(slugify("  NMDC Feed Launches New Café Line!  "), "nmdc-feed-launches-new-cafe-line");
  assert.equal(slugify("100% Natural -- Herbacough"), "100-natural-herbacough");
  assert.equal(slugify("<script>"), "script");
  assert.equal(slugify("!!!"), "");
  assert.ok(slugify("a".repeat(400)).length <= 180);
});

test("numeric article candidates and canonical URLs cannot steal numeric ID paths", async () => {
  const { newsSlugBase } = await import("../src/modules/v1/news/news.service");
  const { newsArticlePath, newsIdParamSchema, normalizeNewsId, newsSlugLookupSchema, setHomepageLeadRequestSchema } = await import("@repo/shared-schema");
  assert.equal(newsSlugBase("2026"), "article-2026");
  assert.equal(newsSlugBase("  ００２０２６  "), "article-002026");
  assert.equal(newsSlugBase("123".repeat(100)).length, 180);
  assert.equal(newsSlugBase("2026 launches"), "2026-launches");
  assert.equal(newsArticlePath({ id:"11",slug:"2026" }), "/news/11");
  assert.equal(newsArticlePath({ id:"11",slug:"0011" }), "/news/11");
  assert.equal(newsArticlePath({ id:"11",slug:"" }), "/news/11");
  assert.equal(newsArticlePath({ id:"11",slug:"article-2026" }), "/news/article-2026");
  assert.equal(normalizeNewsId("0002026"),"2026");
  assert.equal(normalizeNewsId("0"),"0");
  assert.equal(normalizeNewsId("9223372036854775807"),"9223372036854775807");
  assert.equal(normalizeNewsId("9223372036854775808"),null);
  assert.equal(normalizeNewsId("9".repeat(512)),null);
  assert.equal(newsIdParamSchema.safeParse("1e3").success,false);
  assert.equal(setHomepageLeadRequestSchema.safeParse({newsId:"not-a-number"}).success,false);
  assert.equal(setHomepageLeadRequestSchema.safeParse({newsId:"0"}).success,false);
  assert.equal(newsSlugLookupSchema.safeParse("2026").success,false);
  assert.equal(newsSlugLookupSchema.safeParse("Old-Article").success,true);
  assert.equal(newsSlugLookupSchema.safeParse("..").success,false);
});
