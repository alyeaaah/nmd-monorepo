/**
 * Seeds `premium_contents.slug` for rows that have none, using the same
 * format the app uses at creation: `<slugified-title>-<unix-seconds of created_at>`
 * (`-2`, `-3`… on collision). Existing slugs are never changed: they may
 * already be in shared links.
 *
 * Migration 20261026000000_add_premium_content_slug backfills every row
 * already; this script is the idempotent safety net (rows inserted by hand,
 * restored dumps, etc.).
 *
 * Dry run by default:
 *   pnpm --filter backend-api seed:premium-content-slugs
 *   pnpm --filter backend-api seed:premium-content-slugs -- --apply
 */
import "dotenv/config";
import { prisma } from "../src/config/prisma";
import { uniquePremiumContentSlug } from "../src/modules/v1/premium-contents/premium-contents.service";

const apply = process.argv.includes("--apply");

async function main() {
  const rows = await prisma.$queryRaw<{ id: bigint; title: string; created_at: Date }[]>`
    SELECT "id", "title", "created_at" FROM "premium_contents"
    WHERE "slug" IS NULL OR btrim("slug") = ''
    ORDER BY "id"
  `;
  console.log(`${rows.length} premium content row(s) without a slug`);

  for (const row of rows) {
    // One transaction per row so each new slug is visible to the next
    // collision check; the unique index is the final guarantee.
    const slug = await prisma.$transaction(async (tx) => {
      const next = await uniquePremiumContentSlug(tx, row.title, row.created_at);
      if (apply) {
        await tx.$executeRaw`UPDATE "premium_contents" SET "slug" = ${next} WHERE "id" = ${row.id}`;
      }
      return next;
    });
    console.log(`id=${row.id}: ${apply ? "set" : "would set"} slug=${slug}`);
  }

  if (!apply && rows.length) console.log("Dry run only. Re-run with --apply to write.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
