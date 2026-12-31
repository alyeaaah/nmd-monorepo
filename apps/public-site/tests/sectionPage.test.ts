import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeSectionPage, sectionPageHref } from "../src/lib/sectionPage";

test("section page normalization rejects ambiguous and out-of-range input", () => {
  for (const value of [undefined, [], ["2", "3"], "", "0", "-1", "1.5", "1e2", "Infinity", "9999999999999999"]) assert.equal(normalizeSectionPage(value), 1);
  assert.equal(normalizeSectionPage("2"), 2);
  assert.equal(normalizeSectionPage("0003"), 3);
});

test("section control and canonical URLs retain the slug and page", () => {
  assert.equal(sectionPageHref("world-news"), "/section/world-news");
  assert.equal(sectionPageHref("world-news", 2), "/section/world-news?page=2");
  assert.equal(sectionPageHref("a/b", 3), "/section/a%2Fb?page=3");
});
