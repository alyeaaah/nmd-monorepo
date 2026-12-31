import assert from "node:assert/strict";
import { test } from "node:test";
import { editedNewsQueryHref, newsPageHref } from "../src/lib/newsSearch";

test("only a changed normalized search resets pagination", () => {
  assert.equal(editedNewsQueryHref("  summary ", "summary", "42"), null);
  assert.equal(editedNewsQueryHref("summary new", "summary", "42"), "/news?q=summary+new&categoryId=42");
  assert.equal(editedNewsQueryHref("", "summary", "42"), "/news?categoryId=42");
  assert.equal(editedNewsQueryHref("  ", undefined), null);
});
test("paging and category URLs preserve committed filters", () => {
  assert.equal(newsPageHref({ q: "news & health", categoryId: "42", page: 2 }), "/news?q=news+%26+health&categoryId=42&page=2");
  assert.equal(newsPageHref({ q: "news", page: 1 }), "/news?q=news");
  assert.equal(newsPageHref({}), "/news");
});
