import assert from "node:assert/strict";
import { test } from "node:test";
import {
  discoveryEventSchema,
  type DiscoveryEvent,
} from "@repo/shared-schema/v1/discovery-metrics";
import { createDiscoveryTracker } from "../src/lib/discovery-tracker";

test("discovery event allowlist rejects raw queries, URLs and all extraneous identity fields", () => {
  assert.ok(
    discoveryEventSchema.safeParse({ type: "search_completed" }).success,
  );
  assert.ok(discoveryEventSchema.safeParse({ type: "search_empty" }).success);
  for (const source of ["search", "section", "homepage_lead"])
    assert.ok(
      discoveryEventSchema.safeParse({ type: "article_open", source }).success,
    );
  for (const event of [
    { type: "search_completed", query: "private health phrase" },
    {
      type: "article_open",
      source: "search",
      url: "https://example.invalid/news/private",
    },
    { type: "search_empty", searchId: "persistent" },
    { type: "article_open", source: "staff" },
    {
      type: "article_open",
      source: "section",
      referrer: "https://example.invalid/secret",
    },
    { type: "article_open", source: "homepage_lead", userId: "identity" },
    { type: "search_empty", timestamp: Date.now() },
  ])
    assert.equal(discoveryEventSchema.safeParse(event).success, false);
});

test("two committed searches, one empty and only one opening despite repeat, back and pagination", () => {
  const events: DiscoveryEvent[] = [];
  let enabled = true,
    time = 100;
  const tracker = createDiscoveryTracker({
    eligible: () => enabled,
    emit: (e) => events.push(e),
    now: () => time,
  });
  const empty = "/news?q=private-empty";
  const successful = "/news?q=private-success&categoryId=42";
  // A direct bookmarked link and a result-only mount do not count.
  tracker.completeSearch(empty, 0);
  assert.equal(events.length, 0);
  tracker.beginSearch(empty);
  tracker.completeSearch(successful, 10); // stale result from another route
  assert.equal(events.length, 0);
  tracker.completeSearch(empty, 0);
  tracker.completeSearch(empty, 0); // re-render
  tracker.completeSearch(empty + "&page=2", 0);
  tracker.prepareArticle("/news/slug", "search", empty);
  tracker.arriveArticle("/news/slug");
  tracker.beginSearch(successful);
  tracker.completeSearch(successful, 20);
  tracker.completeSearch(successful + "&page=2", 20);
  tracker.prepareArticle("/news/first", "search", successful + "&page=2");
  tracker.arriveArticle("/news/first");
  tracker.arriveArticle("/news/first");
  tracker.prepareArticle("/news/second", "search", successful);
  tracker.arriveArticle("/news/second");
  assert.deepEqual(events, [
    { type: "search_completed" },
    { type: "search_empty" },
    { type: "search_completed" },
    { type: "article_open", source: "search" },
  ]);
  // Direct article load after a reload cannot open an earlier search again.
  const afterReload = createDiscoveryTracker({
    eligible: () => true,
    emit: (e) => events.push(e),
  });
  afterReload.completeSearch(successful, 20);
  afterReload.arriveArticle("/news/second");
  afterReload.prepareArticle("/news/second", "search", successful);
  afterReload.arriveArticle("/news/second");
  assert.equal(events.length, 4);
  // Source classification only on actual matching article landing.
  tracker.prepareArticle("/news/lead", "homepage_lead");
  tracker.arriveArticle("/news/lead");
  tracker.prepareArticle("/news/section", "section");
  tracker.arriveArticle("/news/wrong");
  tracker.arriveArticle("/news/section"); // abandoned navigation lost
  tracker.prepareArticle("/news/section", "section");
  tracker.arriveArticle("/news/section");
  tracker.prepareArticle("/news/section?preview=1", "section");
  tracker.arriveArticle("/news/section");
  assert.deepEqual(events.slice(4), [
    { type: "article_open", source: "homepage_lead" },
    { type: "article_open", source: "section" },
  ]);
  assert.ok(!JSON.stringify(events).includes("private"));

  // Failed destination/API and abandoned pending intent aren't empty searches.
  tracker.beginSearch("/news?q=outage");
  tracker.completeSearch("/news?q=outage", null);
  tracker.completeSearch("/news?q=outage", 0);
  tracker.beginSearch("/news?q=late");
  time += 31_000;
  tracker.completeSearch("/news?q=late", 0);
  assert.equal(events.length, 6);
  // Denied consent clears pending/active state and cannot be retroactively counted.
  tracker.beginSearch("/news?q=consent");
  enabled = false;
  tracker.completeSearch("/news?q=consent", 0);
  enabled = true;
  tracker.completeSearch("/news?q=consent", 0);
  assert.equal(events.length, 6);
  tracker.beginSearch("/news?q=consent");
  tracker.completeSearch("/news?q=consent", 2);
  enabled = false;
  tracker.prepareArticle("/news/first", "search", "/news?q=consent");
  tracker.arriveArticle("/news/first");
  enabled = true;
  tracker.prepareArticle("/news/first", "search", "/news?q=consent");
  tracker.arriveArticle("/news/first");
  assert.equal(events.length, 7);
});
