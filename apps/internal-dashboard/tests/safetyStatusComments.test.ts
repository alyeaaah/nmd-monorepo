import assert from "node:assert/strict";
import { test } from "node:test";
import { safetyReportDetailDtoSchema } from "@repo/shared-schema/v1";
import { formatRelativeTime } from "../src/pages/safety/safetyReportHelpers";

test("comment times read as just now, minutes, hours, then a date", () => {
  const now = Date.parse("2026-11-03T12:00:00Z");
  const ago = (seconds: number) => new Date(now - seconds * 1000).toISOString();
  assert.equal(formatRelativeTime(ago(5), now), "Just now");
  assert.equal(formatRelativeTime(ago(120), now), "2m ago");
  assert.equal(formatRelativeTime(ago(3 * 3600), now), "3h ago");
  assert.match(formatRelativeTime(ago(2 * 86400), now), /Nov 1, 2026/);
});

test("status history entries without comments parse as an empty thread", () => {
  const parsed = safetyReportDetailDtoSchema.parse({
    id: "7",
    type: "side-effect",
    status: "in-progress",
    reporterType: null,
    fullName: "Ada Obi",
    email: "ada@example.com",
    phone: null,
    productName: "Boska",
    batchNumber: null,
    patientInitials: null,
    patientAge: null,
    patientGender: null,
    description: "Rash",
    consent: true,
    createdAt: "2026-11-01T08:00:00.000Z",
    updatedAt: "2026-11-02T08:00:00.000Z",
    attachments: [],
    logs: [
      {
        id: "1",
        fromStatus: null,
        toStatus: "new",
        note: null,
        actorName: null,
        createdAt: "2026-11-01T08:00:00.000Z",
      },
    ],
  });
  assert.deepEqual(parsed.logs[0]!.comments, []);
});
