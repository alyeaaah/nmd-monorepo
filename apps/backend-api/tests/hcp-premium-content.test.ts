import assert from "node:assert/strict";
import { test } from "node:test";

// The database delegate is mocked; this test never connects to PostgreSQL.
process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.JWT_SECRET ??= "premium-content-test-secret";
process.env.CLOUDINARY_URL ??= "cloudinary://test:test@test";

async function dependencies() {
  const { prisma } = await import("../src/config/prisma");
  const { premiumContentService } =
    await import("../src/modules/v1/premium-contents/premium-contents.service");
  return { prisma, premiumContentService };
}

test("HCP detail lookup restricts content to published, non-deleted records", async (t) => {
  const { prisma, premiumContentService } = await dependencies();
  const original = prisma.premiumContent.findFirst;
  t.after(() => {
    prisma.premiumContent.findFirst = original;
  });
  const lookup = t.mock.fn(async (args: unknown) => {
    assert.deepEqual(args, {
      where: { id: 42n, deletedAt: null, publicationStatus: "PUBLISHED" },
    });
    return null;
  });
  prisma.premiumContent.findFirst = lookup as typeof original;
  assert.equal(await premiumContentService.findPublishedById("42"), null);
  assert.equal(lookup.mock.callCount(), 1);
});
