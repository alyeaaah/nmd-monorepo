import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.JWT_SECRET ??= "safety-log-comments-test-secret";
process.env.CLOUDINARY_URL ??= "cloudinary://test:test@test";

const at = (iso: string) => new Date(iso);

function report() {
  return {
    id: 7n,
    type: "side_effect",
    status: "in_progress",
    reporterType: "Patient",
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
    createdAt: at("2026-11-01T08:00:00Z"),
    updatedAt: at("2026-11-02T08:00:00Z"),
    attachments: [],
    logs: [
      {
        id: 2n,
        safetyReportId: 7n,
        fromStatus: "new",
        toStatus: "in_progress",
        note: "Initial review completed.",
        actorId: "8b7f9a52-0f4a-4f3b-9b8e-3a1d2c4e5f60",
        actorName: "Esther Howard",
        createdAt: at("2026-11-02T08:00:00Z"),
        comments: [
          {
            id: 11n,
            logId: 2n,
            body: "Follow-up scheduled.",
            authorId: "8b7f9a52-0f4a-4f3b-9b8e-3a1d2c4e5f60",
            authorName: "Esther Howard",
            createdAt: at("2026-11-02T09:00:00Z"),
          },
        ],
      },
      {
        id: 1n,
        safetyReportId: 7n,
        fromStatus: null,
        toStatus: "new",
        note: null,
        actorId: null,
        actorName: null,
        createdAt: at("2026-11-01T08:00:00Z"),
        comments: [],
      },
    ],
  };
}

test("status history comments are only exposed to people who can update", async () => {
  const { toSafetyReportDetailDto } = await import(
    "../src/modules/v1/safety/safety.service"
  );
  const editor = toSafetyReportDetailDto(report() as never, { includeComments: true });
  assert.deepEqual(editor.logs[0]!.comments, [
    {
      id: "11",
      body: "Follow-up scheduled.",
      authorId: "8b7f9a52-0f4a-4f3b-9b8e-3a1d2c4e5f60",
      authorName: "Esther Howard",
      createdAt: "2026-11-02T09:00:00.000Z",
    },
  ]);

  const viewer = toSafetyReportDetailDto(report() as never, { includeComments: false });
  assert.deepEqual(viewer.logs[0]!.comments, []);
  // The note written with the status change stays visible to viewers.
  assert.equal(viewer.logs[0]!.note, "Initial review completed.");
});

test("comments go on status changes only, never on the submitted entry", async (t) => {
  const { prisma } = await import("../src/config/prisma");
  const { safetyReportService, SafetyReportServiceError } = await import(
    "../src/modules/v1/safety/safety.service"
  );
  const created: unknown[] = [];
  const originalCreate = prisma.safetyReportLogComment.create;
  const originalFind = prisma.safetyReport.findUniqueOrThrow;
  t.after(() => {
    prisma.safetyReportLogComment.create = originalCreate;
    prisma.safetyReport.findUniqueOrThrow = originalFind;
  });
  prisma.safetyReportLogComment.create = (async (args: { data: unknown }) => {
    created.push(args.data);
    return args.data;
  }) as never;
  prisma.safetyReport.findUniqueOrThrow = (async () => report()) as never;
  const author = {
    user: { id: "11111111-1111-4111-8111-111111111111", name: "Jeremy Bollen" },
  } as never;

  await safetyReportService.addLogComment(
    report() as never,
    "2",
    { body: "  Lab results back.  " },
    author,
  );
  assert.deepEqual(created, [
    {
      logId: 2n,
      body: "Lab results back.",
      authorId: "11111111-1111-4111-8111-111111111111",
      authorName: "Jeremy Bollen",
    },
  ]);

  const rejects = (logId: string, status: number) =>
    assert.rejects(
      safetyReportService.addLogComment(report() as never, logId, { body: "x" }, author),
      (error: unknown) =>
        error instanceof SafetyReportServiceError && error.status === status,
    );
  await rejects("1", 400); // "Report submitted" has no previous status.
  await rejects("99", 404); // Not a log of this report.
  assert.equal(created.length, 1);
});
