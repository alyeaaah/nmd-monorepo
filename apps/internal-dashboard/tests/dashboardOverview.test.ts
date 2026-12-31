import assert from "node:assert/strict";
import test from "node:test";
import {
  dashboardRangeStart,
  isDashboardRange,
} from "../src/pages/dashboard/dashboardOverviewHelpers";

test("dashboard range starts at local midnight, including today", () => {
  const now = new Date(2026, 10, 3, 15, 30);
  const start = new Date(dashboardRangeStart("30d", now)!);
  assert.equal(start.getFullYear(), 2026);
  assert.equal(start.getMonth(), 9);
  assert.equal(start.getDate(), 5);
  assert.equal(start.getHours(), 0);
  assert.equal(dashboardRangeStart("7d", now), new Date(2026, 9, 28).toISOString());
  assert.equal(dashboardRangeStart("all", now), undefined);
});

test("only known ranges are accepted from the URL", () => {
  assert.equal(isDashboardRange("90d"), true);
  assert.equal(isDashboardRange("365d"), false);
  assert.equal(isDashboardRange(null), false);
});

import type { PermissionCode } from "@repo/shared-schema/v1/permissions";
import { newsroomQueues, queueListPath, queuePreviewQuery } from "../src/pages/dashboard/dashboardOverviewHelpers";
import { newsListQueryFromSearch } from "../src/pages/news/newsListHelpers";

const grants = (...codes: PermissionCode[]) => (code: PermissionCode) => codes.includes(code);

test("newsroom queues respect effective grants for synthetic editor, reporter, staff admin, mixed and disabled users", () => {
  assert.deepEqual(newsroomQueues(grants("dashboard.view", "news.view", "news.publish")).map(q => q.key), ["drafts", "review", "published"]);
  assert.deepEqual(newsroomQueues(grants("dashboard.view", "news.view", "news.create")).map(q => q.key), ["drafts", "published"]);
  assert.deepEqual(newsroomQueues(grants("dashboard.view", "cms_staff.view", "roles.view")), []);
  assert.deepEqual(newsroomQueues(grants("dashboard.view", "nmd_profile.view", "news.view", "news.publish")).map(q => q.key), ["drafts", "review", "published"]);
  assert.deepEqual(newsroomQueues(grants()), []);
  assert.deepEqual(newsroomQueues(grants("news.publish")), []);
});

test("all queue preview filters and linked full-list filters are identical apart from page size", () => {
  for (const createdFrom of [undefined, "2026-12-01T00:00:00.000Z"]) {
    for (const queue of newsroomQueues(grants("news.view", "news.publish"))) {
      const path = new URL(queueListPath(queue, createdFrom), "http://localhost");
      const preview = queuePreviewQuery(queue, createdFrom);
      assert.equal(preview.pageSize, 3);
      assert.deepEqual(newsListQueryFromSearch(path.searchParams), { ...preview, pageSize: 20 });
      path.searchParams.set("page", "2");
      assert.deepEqual(newsListQueryFromSearch(path.searchParams), { ...preview, pageSize: 20, page: 2 });
    }
  }
  assert.equal(newsListQueryFromSearch(new URLSearchParams("sortBy=bogus&createdFrom=bogus")).createdFrom, undefined);
  assert.equal(newsListQueryFromSearch(new URLSearchParams("sortBy=bogus")).sortBy, "createdAt");
});
