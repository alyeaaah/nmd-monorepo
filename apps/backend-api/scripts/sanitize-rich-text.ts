/**
 * One-off backfill: re-sanitize rich text stored before write-time
 * sanitization existed (news.content, premium_contents.content,
 * journals.abstract / journals.evidence_summary).
 *
 * Dry run by default — prints what would change. Apply with:
 *   pnpm --filter backend-api migration:sanitize-rich-text -- --apply
 *
 * Writes only the rich-text column (no updated_at bump) so optimistic
 * concurrency tokens held by open editors stay valid.
 */
import "dotenv/config";
import { prisma } from "../src/config/prisma";
import { sanitizeStoredRichText } from "../src/lib/rich-text";

const apply = process.argv.includes("--apply");

type Row = { id: bigint; value: string | null };
type Target = { table: string; column: string };

const targets: Target[] = [
  { table: "news", column: "content" },
  { table: "premium_contents", column: "content" },
  { table: "journals", column: "abstract" },
  { table: "journals", column: "evidence_summary" },
];

async function backfill({ table, column }: Target) {
  const rows = await prisma.$queryRawUnsafe<Row[]>(
    `SELECT "id", "${column}" AS value FROM "${table}" WHERE "${column}" IS NOT NULL`,
  );
  let changed = 0;
  for (const row of rows) {
    const clean = sanitizeStoredRichText(row.value);
    if (clean === row.value) continue;
    changed += 1;
    console.log(`${table}.${column} id=${row.id}: ${apply ? "sanitized" : "would sanitize"}`);
    if (apply) {
      await prisma.$executeRawUnsafe(
        `UPDATE "${table}" SET "${column}" = $1 WHERE "id" = $2`,
        clean,
        row.id,
      );
    }
  }
  console.log(`${table}.${column}: ${changed}/${rows.length} rows ${apply ? "updated" : "need sanitizing"}`);
}

async function main() {
  for (const target of targets) await backfill(target);
  if (!apply) console.log("Dry run only. Re-run with --apply to write changes.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
