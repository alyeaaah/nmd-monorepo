import test from "node:test";
import assert from "node:assert/strict";
import { buildBreakingPlacement, resolveBreakingInterval } from "../src/pages/dashboard/breakingPlacementTime";

const now = new Date("2030-01-01T00:00:00Z");
test("breaking placement converts local wall times, allows active start and requires future expiry", () => {
  const time = resolveBreakingInterval("2030-01-01T06:59", "2030-01-01T07:30", "Asia/Jakarta", now);
  assert.deepEqual(time, { ok: true, startsAt: "2029-12-31T23:59:00.000Z", expiresAt: "2030-01-01T00:30:00.000Z" });
  assert.deepEqual(buildBreakingPlacement("42", " Breaking ", 3, time), {
    newsId: "42", label: "Breaking", expectedVersion: 3, startsAt: "2029-12-31T23:59:00.000Z", expiresAt: "2030-01-01T00:30:00.000Z",
  });
  for (const [id,label,version] of [["bad","Alert",3],["42","a".repeat(81),3],["42","",3],["42","a\nb",3],["42","Alert",-1]] as const)
    assert.equal(buildBreakingPlacement(id,label,version,time), null);
  for (const args of [
    ["2030-01-01T07:30","2030-01-01T07:30","Asia/Jakarta"],
    ["2030-01-01T08:00","2030-01-01T07:30","Asia/Jakarta"],
    ["2030-01-01T06:30","2030-01-01T07:00","Asia/Jakarta"],
    ["2030-01-01T06:30","2030-01-01T07:30","Not/AZone"],
    ["2030-03-10T02:30","2030-03-10T04:00","America/New_York"],
    ["2030-11-03T01:30","2030-11-03T04:00","America/New_York"],
  ] as const) assert.equal(resolveBreakingInterval(...args, now).ok, false, args.join(" "));
});
