import test from "node:test";
import assert from "node:assert/strict";
import { activeBreakingPlacement, breakingDeadline, breakingStoryHref } from "../src/lib/breakingBanner";

const entry = { newsId: "42", label: "Breaking", title: "Approved story", slug: "approved-story",
  startsAt: "2030-01-01T00:00:00.000Z", expiresAt: "2030-01-01T01:00:00.000Z" };
const start = Date.parse(entry.startsAt), expiry = Date.parse(entry.expiresAt);
test("breaking banner includes start, excludes expiry and validates input", () => {
  assert.equal(activeBreakingPlacement(entry,start-1),null);
  assert.deepEqual(activeBreakingPlacement(entry,start),entry);
  assert.deepEqual(activeBreakingPlacement(entry,expiry-1),entry);
  assert.equal(activeBreakingPlacement(entry,expiry),null);
  assert.equal(activeBreakingPlacement(entry,expiry+1),null);
  for (const input of [null,{...entry,newsId:"https://evil.example"},{...entry,expiresAt:entry.startsAt},{...entry,label:"x\ny"},{...entry,extra:true}])
    assert.equal(activeBreakingPlacement(input,start),null);
  assert.equal(breakingStoryHref(entry),"/news/approved-story");
  assert.equal(breakingStoryHref({...entry,slug:"https://evil.example"}),"/news/42");
  assert.equal(breakingStoryHref({...entry,slug:"../admin"}),"/news/42");
});
test("monotonic deadline compensates for a slow wall clock and response age", () => {
  assert.equal(breakingDeadline(entry,start,1000,new Date(expiry-3000).toUTCString(),500),2500);
  assert.equal(breakingDeadline(entry,expiry-200,1000,null,100),1200);
  assert.equal(breakingDeadline(entry,expiry+1,1000,null,100),1000);
});
