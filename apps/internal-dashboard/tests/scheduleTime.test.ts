// apps/internal-dashboard/src/pages/news/scheduleTime.test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveLocalSchedule } from "../src/pages/news/scheduleTime";

test("resolves a unique New York winter time", () => {
  assert.deepEqual(
    resolveLocalSchedule("2030-01-15T12:30", "America/New_York", new Date("2029-01-01T00:00:00Z")),
    { kind: "unique", scheduledFor: "2030-01-15T17:30:00.000Z" },
  );
});

test("rejects a DST gap", () => {
  assert.equal(
    resolveLocalSchedule("2030-03-10T02:30", "America/New_York", new Date("2030-01-01T00:00:00Z")).kind,
    "gap",
  );
});

test("rejects an ambiguous DST time instead of selecting an offset", () => {
  assert.equal(
    resolveLocalSchedule("2030-11-03T01:30", "America/New_York", new Date("2030-01-01T00:00:00Z")).kind,
    "ambiguous",
  );
});

test("supports fractional-hour zones", () => {
  assert.deepEqual(
    resolveLocalSchedule("2030-01-15T12:00", "Asia/Kathmandu", new Date("2029-01-01T00:00:00Z")),
    { kind: "unique", scheduledFor: "2030-01-15T06:15:00.000Z" },
  );
});

test("rejects invalid zones, malformed dates, and past instants", () => {
  assert.equal(resolveLocalSchedule("2030-01-15T12:00", "Not/AZone", new Date("2029-01-01")).kind, "invalid");
  assert.equal(resolveLocalSchedule("2030-02-30T12:00", "UTC").kind, "invalid");
  assert.equal(
    resolveLocalSchedule("2030-01-15T12:00", "UTC", new Date("2030-01-15T12:00:00Z")).kind,
    "invalid",
  );
});

test("supports date rollover, half-hour zones, and rejects numeric offsets", () => {
  const now = new Date("2029-01-01T00:00:00Z");
  assert.deepEqual(resolveLocalSchedule("2030-01-15T00:15", "Asia/Jakarta", now), {kind:"unique", scheduledFor:"2030-01-14T17:15:00.000Z"});
  assert.deepEqual(resolveLocalSchedule("2030-01-15T10:00", "Australia/Adelaide", now), {kind:"unique", scheduledFor:"2030-01-14T23:30:00.000Z"});
  assert.equal(resolveLocalSchedule("2030-01-15T12:00", "+01:00", now).kind,"invalid");
});

