import assert from "node:assert/strict";
import { test } from "node:test";
import type { NewsListItemDto } from "@repo/shared-schema";
import { buildRss, RSS_PAGE_SIZE, xmlText } from "../src/lib/rss";

const siteUrl = new URL("https://example.test");
const date = "2026-12-30T10:00:00.000Z";

function story(id: string, changes: Partial<NewsListItemDto> = {}): NewsListItemDto {
  return {
    id, slug: "story-" + id, title: "Story " + id, excerpt: "Summary", author: null,
    categoryId: null, category: null, thumbnailUrl: null, metaDescription: null,
    publicationStatus: "PUBLISHED", publishedAt: date, createdAt: date,
    updatedAt: date, deletedAt: null, ...changes,
  };
}
function page(data: NewsListItemDto[], total = data.length) {
  return { data, meta: { page: 1, pageSize: RSS_PAGE_SIZE, total } };
}
const render = (data: NewsListItemDto[], total = data.length) =>
  buildRss(page(data, total), siteUrl, "NMDC Feed");

test("empty is a valid feed, not an outage", () => {
  const xml = render([]);
  assert.match(xml, /<rss version="2.0">/);
  assert.match(xml, /<title>NMDC Feed<\/title>/);
  assert.doesNotMatch(xml, /<item>/);
});
test("escaped text preserves XML scalars, replaces prohibited characters", () => {
  assert.equal(xmlText("A & < > \" ' \u0000 \uD800 😊"), "A &amp; &lt; &gt; &quot; &apos; � � 😊");
  const xml = render([story("1", { title: "News & <tag>", excerpt: "A & B" })]);
  assert.ok(xml.includes("News &amp; &lt;tag&gt;"));
  assert.ok(xml.includes("A &amp; B"));
  assert.doesNotMatch(xml, /<tag>/);
});
test("newest first, deterministic tie, canonical URL and stable GUID after correction", () => {
  const xml = render([story("2"), story("3"), story("1", { publishedAt: "2026-12-31T10:00:00.000Z" })]);
  const ids = [...xml.matchAll(/<guid isPermaLink="false">urn:nmdc-feed:news:(\d+)<\/guid>/g)].map(m => m[1]);
  assert.deepEqual(ids, ["1", "3", "2"]);
  assert.match(xml, /https:\/\/example.test\/news\/story-1/);
  assert.match(xml, /Thu, 31 Dec 2026 10:00:00 GMT/);
  const corrected = render([story("1", { slug: "corrected-story", title: "Correction", updatedAt: "2027-01-01T12:00:00.000Z" })]);
  assert.match(corrected, /urn:nmdc-feed:news:1/);
  assert.match(corrected, /https:\/\/example.test\/news\/corrected-story/);
  assert.match(render([story("1", { slug: "2" })]), /https:\/\/example.test\/news\/1/);
});
test("fail closed for invalid, private, or incomplete rows", () => {
  for (const invalid of [
    story("1", { publicationStatus: "DRAFT", publishedAt: null }),
    story("1", { deletedAt: date }),
    story("1", { publishedAt: null }),
    story("1", { publishedAt: "not-date" }),
    story("01"), story("0"), story("9223372036854775808"),
  ]) assert.throws(() => render([invalid]));
  assert.throws(() => render([story("1"), story("1")]));
  assert.throws(() => render([story("1")], 2));
  assert.throws(() => buildRss({ ...page([]), meta: { page: 2, pageSize: 50, total: 0 } }, siteUrl, "NMDC Feed"));
});
test("bounds result and allows a complete first page of a larger collection", () => {
  const data = Array.from({ length: RSS_PAGE_SIZE }, (_, i) => story(String(i + 1)));
  assert.equal([...render(data, 1000).matchAll(/<item>/g)].length, RSS_PAGE_SIZE);
});
