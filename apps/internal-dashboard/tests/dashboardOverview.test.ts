import assert from "node:assert/strict";
import test from "node:test";
import {
  dashboardRangeStart,
  isDashboardRange,
  newestFirst,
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

test("lists are merged newest first and trimmed", () => {
  const rows = newestFirst(
    [
      [{ id: "a", createdAt: "2026-11-01T00:00:00.000Z" }],
      [
        { id: "b", createdAt: "2026-11-03T00:00:00.000Z" },
        { id: "c", createdAt: "2026-10-01T00:00:00.000Z" },
      ],
    ],
    2,
  );
  assert.deepEqual(rows.map((row) => row.id), ["b", "a"]);
});
