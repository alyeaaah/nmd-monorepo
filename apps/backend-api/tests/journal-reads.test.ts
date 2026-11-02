import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.JWT_SECRET ??= "journal-read-test-secret";
process.env.CLOUDINARY_URL ??= "cloudinary://test:test@test";

test("journal read state is isolated by user, idempotent, reversible, and limited to published journals", async (t) => {
  const { prisma } = await import("../src/config/prisma");
  const { journalReadsService } =
    await import("../src/modules/v1/journals/journal-reads.service");
  const rows = new Map<string, { readAt: Date }>();
  const key = (value: { userId: string; journalId: bigint }) =>
    `${value.userId}:${value.journalId}`;
  const count = async ({
    where,
  }: {
    where: { id: bigint; deletedAt: unknown; publicationStatus: string };
  }) => {
    assert.equal(where.deletedAt, null);
    assert.equal(where.publicationStatus, "PUBLISHED");
    return where.id === 42n ? 1 : 0;
  };
  const reads = {
    findUnique: async ({ where }: any) =>
      rows.get(key(where.userId_journalId)) ?? null,
    upsert: async ({ where }: any) => {
      const id = key(where.userId_journalId);
      if (!rows.has(id))
        rows.set(id, { readAt: new Date("2026-10-22T00:00:00Z") });
      return rows.get(id)!;
    },
    deleteMany: async ({ where }: any) => {
      rows.delete(key(where));
      return { count: 1 };
    },
  };
  const originalTransaction = prisma.$transaction;
  const originalCount = prisma.journal.count;
  const originalRead = prisma.journalRead.findUnique;
  t.after(() => {
    prisma.$transaction = originalTransaction;
    prisma.journal.count = originalCount;
    prisma.journalRead.findUnique = originalRead;
  });
  prisma.$transaction = (async (callback: any) =>
    callback({ journal: { count }, journalRead: reads })) as any;
  prisma.journal.count = count as any;
  prisma.journalRead.findUnique = reads.findUnique as any;

  assert.deepEqual(await journalReadsService.get("user-a", "42"), {
    isRead: false,
    readAt: null,
  });
  const first = await journalReadsService.set("user-a", "42", true);
  assert.equal(first.isRead, true);
  assert.deepEqual(await journalReadsService.set("user-a", "42", true), first);
  assert.deepEqual(await journalReadsService.get("user-a", "42"), first);
  assert.deepEqual(await journalReadsService.get("user-b", "42"), {
    isRead: false,
    readAt: null,
  });
  await journalReadsService.set("user-b", "42", true);
  await journalReadsService.set("user-a", "42", false);
  assert.equal((await journalReadsService.get("user-a", "42")).isRead, false);
  assert.equal((await journalReadsService.get("user-b", "42")).isRead, true);
  await assert.rejects(
    journalReadsService.set("user-a", "43", true),
    /Journal not found/,
  );
  assert.equal(rows.has("user-a:43"), false);
});

test("bookmark status lookup filters visible IDs and the current user instead of inspecting a truncated bookmark page", async (t) => {
  const { prisma } = await import("../src/config/prisma");
  const { bookmarkService } =
    await import("../src/modules/v1/bookmarks/bookmarks.service");
  const originalFind = prisma.bookmark.findMany;
  const originalCount = prisma.bookmark.count;
  t.after(() => {
    prisma.bookmark.findMany = originalFind;
    prisma.bookmark.count = originalCount;
  });
  const expected = {
    userId: "user-a",
    deletedAt: null,
    contentType: "JOURNAL",
    contentId: { in: [42n, 999n] },
  };
  prisma.bookmark.findMany = (async ({ where }: any) => {
    assert.deepEqual(where, expected);
    return [];
  }) as any;
  prisma.bookmark.count = (async ({ where }: any) => {
    assert.deepEqual(where, expected);
    return 0;
  }) as any;
  assert.deepEqual(
    await bookmarkService.findPage("user-a", {
      contentType: "JOURNAL",
      contentIds: "42,999",
      page: 1,
      pageSize: 100,
      sort: "newest",
    }),
    { bookmarks: [], total: 0, titles: new Map() },
  );
});

test("removing a bookmark soft-deletes only the current user's active bookmark and is idempotent", async (t) => {
  const { prisma } = await import("../src/config/prisma");
  const { bookmarkService } =
    await import("../src/modules/v1/bookmarks/bookmarks.service");
  const originalUpdateMany = prisma.bookmark.updateMany;
  t.after(() => {
    prisma.bookmark.updateMany = originalUpdateMany;
  });
  const active = new Set(["user-a:JOURNAL:42"]);
  prisma.bookmark.updateMany = (async ({ where, data }: any) => {
    assert.equal(where.deletedAt, null);
    assert.ok(data.deletedAt instanceof Date);
    const key = `${where.userId}:${where.contentType}:${where.contentId}`;
    const count = active.delete(key) ? 1 : 0;
    return { count };
  }) as any;

  assert.equal(
    await bookmarkService.remove("user-b", { contentType: "JOURNAL", contentId: 42 }),
    false,
  );
  assert.equal(active.has("user-a:JOURNAL:42"), true);
  assert.equal(
    await bookmarkService.remove("user-a", { contentType: "JOURNAL", contentId: 42 }),
    true,
  );
  assert.equal(
    await bookmarkService.remove("user-a", { contentType: "JOURNAL", contentId: 42 }),
    false,
  );
});
