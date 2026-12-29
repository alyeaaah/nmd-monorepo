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
