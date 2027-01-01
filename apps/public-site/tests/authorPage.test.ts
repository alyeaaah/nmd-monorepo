import assert from "node:assert/strict";
import { test } from "node:test";
import { authorPageHref, normalizeAuthorPage, MAX_AUTHOR_PAGE } from "../src/lib/authorPage";
test("author page paths canonicalize page 1 and encode bounded pagination",()=>{
  assert.equal(authorPageHref("same-name"),"/authors/same-name");
  assert.equal(authorPageHref("same-name",2),"/authors/same-name?page=2");
  for(const v of [undefined,["2"],"0","-1","1.5","abc",String(MAX_AUTHOR_PAGE+1)]) assert.equal(normalizeAuthorPage(v),1);
  assert.equal(normalizeAuthorPage("002"),2);
  for(const slug of ["../admin","https://evil.invalid","a/b","nmdc-ai-desk","123"])assert.throws(()=>authorPageHref(slug),/Invalid public author slug/);
});
