import assert from "node:assert/strict";
import { test } from "node:test";
import { topicPageHref, normalizeTopicPage, MAX_TOPIC_PAGE } from "../src/lib/topicPage";
test("topic page paths canonicalize page 1 and encode bounded pagination",()=>{
  assert.equal(topicPageHref("same-name"),"/topics/same-name");
  assert.equal(topicPageHref("same-name",2),"/topics/same-name?page=2");
  for(const v of [undefined,["2"],"0","-1","1.5","abc",String(MAX_TOPIC_PAGE+1)]) assert.equal(normalizeTopicPage(v),1);
  assert.equal(normalizeTopicPage("002"),2);
  for(const slug of ["../admin","https://evil.invalid","a/b","123"])assert.throws(()=>topicPageHref(slug),/Invalid public topic slug/);
});
