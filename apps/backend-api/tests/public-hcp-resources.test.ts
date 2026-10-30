import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { NextFunction, Request, Response } from "express";
import {
  publicHcpResourceQuerySchema,
  publicJournalListResponseSchema,
  publicPremiumContentListResponseSchema,
} from "@repo/shared-schema";

process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.JWT_SECRET ??= "public-hcp-test-secret";
process.env.CLOUDINARY_URL ??= "cloudinary://test:test@test";

// Prisma delegates are proxies, so restore direct method replacements after each test.
function stub(
  t: TestContext,
  target: object,
  method: string,
  replacement: unknown,
) {
  const delegate = target as Record<string, unknown>;
  const original = delegate[method];
  delegate[method] = replacement;
  t.after(() => {
    delegate[method] = original;
  });
}

async function dependencies() {
  const { prisma } = await import("../src/config/prisma");
  const { publicHcpResourcesService: service } =
    await import("../src/modules/v1/public/hcp-resources.service");
  return { prisma, service };
}

test("journal previews only query published, non-deleted rows and omit protected fields", async (t) => {
  const { prisma, service } = await dependencies();
  stub(
    t,
    prisma.journal,
    "findMany",
    async (args: {
      where: unknown;
      select: Record<string, unknown>;
      skip: number;
      take: number;
      orderBy: unknown;
    }) => {
      assert.deepEqual(args.where, {
        deletedAt: null,
        publicationStatus: "PUBLISHED",
      });
      assert.equal(args.skip, 3);
      assert.equal(args.take, 3);
      assert.deepEqual(args.orderBy, [
        { publishedAt: { sort: "desc", nulls: "last" } },
        { id: "desc" },
      ]);
      for (const field of ["sourceUrl", "attachments", "abstract", "keyPoints"])
        assert.equal(args.select[field], undefined);
      return [
        {
          id: 42n,
          title: "Live journal",
          evidenceSummary: encodeURIComponent(
            "<p>First</p><p>Second &amp; third</p><script>secret()</script>",
          ),
          authorName: "Author",
          publisher: "Publisher",
          publishedAt: new Date("2026-10-01"),
          updatedAt: new Date("2026-10-02"),
          category: { name: "Respiratory", status: true, deletedAt: null },
          attachments: [{ url: "https://private.example.com/file.pdf" }],
        },
      ];
    },
  );
  stub(t, prisma.journal, "count", async (args: unknown) => {
    assert.deepEqual(args, {
      where: { deletedAt: null, publicationStatus: "PUBLISHED" },
    });
    return 7;
  });
  const response = await service.journals({ page: 2, pageSize: 3 });
  assert.equal(
    publicJournalListResponseSchema.safeParse(response).success,
    true,
  );
  assert.equal(response.data[0].id, "42");
  assert.equal(response.data[0].summary, "First Second & third");
  assert.equal(response.data[0].year, 2026);
  assert.equal("attachments" in response.data[0], false);
  assert.deepEqual(response.meta, { page: 2, pageSize: 3, total: 7 });
});

test("premium previews cap summaries and exclude article bodies, video URLs and asset identifiers", async (t) => {
  const { prisma, service } = await dependencies();
  stub(
    t,
    prisma.premiumContent,
    "findMany",
    async (args: { where: unknown; select: Record<string, unknown> }) => {
      assert.deepEqual(args.where, {
        deletedAt: null,
        publicationStatus: "PUBLISHED",
      });
      for (const field of ["videoUrl", "videoPublicId", "thumbnailPublicId"])
        assert.equal(args.select[field], undefined);
      return [
        {
          id: 9n,
          title: "Live video",
          type: "VIDEO",
          shortDescription: "<p>" + "A".repeat(400) + "</p>",
          thumbnailUrl: null,
          durationMinutes: 12,
          readingTimeMinutes: null,
          content: "private article",
          videoUrl: "https://private.example.com/video.mp4",
        },
        {
          id: 10n,
          title: "Article without a separate description",
          type: "ARTICLE",
          shortDescription: null,
          content: "<p>Article preview</p>" + "B".repeat(400),
          thumbnailUrl: null,
          durationMinutes: null,
          readingTimeMinutes: 5,
        },
      ];
    },
  );
  stub(t, prisma.premiumContent, "count", async () => 1);
  const response = await service.premiumContents({ page: 1, pageSize: 3 });
  assert.equal(
    publicPremiumContentListResponseSchema.safeParse(response).success,
    true,
  );
  assert.equal(response.data[0].summary.length, 300);
  assert.ok(response.data[0].summary.endsWith("…"));
  assert.equal("content" in response.data[0], false);
  assert.equal("videoUrl" in response.data[0], false);
  assert.ok(response.data[1].summary.startsWith("Article preview "));
  assert.equal(response.data[1].summary.length, 300);
  assert.equal("content" in response.data[1], false);
});

test("pagination defaults to three cards, rejects invalid pages, and cannot request drafts", () => {
  assert.deepEqual(publicHcpResourceQuerySchema.parse({}), {
    page: 1,
    pageSize: 3,
  });
  for (const query of [
    { page: 0 },
    { page: "invalid" },
    { pageSize: 101 },
    { pageSize: -1 },
  ])
    assert.equal(publicHcpResourceQuerySchema.safeParse(query).success, false);
  assert.deepEqual(
    publicHcpResourceQuerySchema.parse({ publicationStatus: "DRAFT" }),
    { page: 1, pageSize: 3 },
  );
});

test("both public routes accept anonymous requests, disable caching and validate pagination", async (t) => {
  const { prisma } = await dependencies();
  stub(t, prisma.journal, "findMany", async () => []);
  stub(t, prisma.journal, "count", async () => 0);
  stub(t, prisma.premiumContent, "findMany", async () => []);
  stub(t, prisma.premiumContent, "count", async () => 0);
  const { publicHcpResourcesRouter: router } =
    await import("../src/modules/v1/public/hcp-resources.router");
  const handle = (
    router as unknown as {
      handle: (req: Request, res: Response, next: NextFunction) => void;
    }
  ).handle.bind(router);
  async function get(url: string, query: Record<string, unknown> = {}) {
    return new Promise<{ status: number; body: unknown; cache?: string }>(
      (resolve, reject) => {
        const headers: Record<string, string> = {};
        let status = 200;
        const res = {
          setHeader: (name: string, value: string) => {
            headers[name] = value;
          },
          status: (value: number) => {
            status = value;
            return res;
          },
          json: (body: unknown) =>
            resolve({ status, body, cache: headers["Cache-Control"] }),
        };
        handle(
          { method: "GET", url, query, headers: {} } as Request,
          res as unknown as Response,
          (error) => reject(error ?? new Error("Route not handled")),
        );
      },
    );
  }
  for (const path of ["/journals", "/premium-contents"]) {
    const response = await get(path);
    assert.equal(response.status, 200);
    assert.equal(response.cache, "no-store");
    assert.deepEqual(response.body, {
      data: [],
      meta: { page: 1, pageSize: 3, total: 0 },
    });
    assert.equal((await get(path, { pageSize: 101 })).status, 400);
  }
});
