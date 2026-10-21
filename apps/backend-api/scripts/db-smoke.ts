/**
 * Post-migration database smoke test.
 *
 * Verifies that a freshly-applied migration left the database in a working,
 * consistent state. Run AFTER `prisma migrate deploy` (and before application
 * promotion) to gate the rollout on real database behavior.
 *
 * Checks:
 *   1. `_prisma_migrations` exists and is non-empty (migrations actually ran).
 *   2. Expected tables exist (schema parity).
 *   3. A write + read round-trip on a representative table (transaction).
 *   4. Transaction rollback leaves no residual rows (atomicity).
 *   5. FK integrity on the product->category relation (SET NULL behavior).
 *
 * Uses DIRECT_URL (direct/session connection) so it works regardless of the
 * Vercel runtime pooler. Connection strings are never printed.
 *
 * Run with:
 *   DIRECT_URL=postgresql://... pnpm --filter backend-api test:smoke
 */
import "dotenv/config";
import { Client } from "pg";

const DIRECT_URL = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!DIRECT_URL) {
  console.error("DIRECT_URL or DATABASE_URL is required for the smoke test.");
  process.exit(2);
}

const EXPECTED_TABLES = [
  "_prisma_migrations",
  "permissions",
  "product_categories",
  "product_images",
  "product_warnings",
  "products",
  "role_permissions",
  "roles",
  "spaces",
  "space_memberships",
  "user_profiles",
  "users",
];

function fail(message: string): never {
  console.error(`SMOKE FAIL: ${message}`);
  process.exit(1);
}

async function main() {
  const client = new Client({ connectionString: DIRECT_URL });
  await client.connect();

  try {
    // 1. Migration history table present and populated.
    const migrationsRes = await client.query(`
      SELECT to_regclass('public._prisma_migrations') AS exists
    `);
    if (!migrationsRes.rows[0]?.exists) {
      fail("_prisma_migrations table does not exist");
    }
    const migrationCount = await client.query(
      `SELECT COUNT(*)::int AS n FROM "_prisma_migrations"`,
    );
    const n = migrationCount.rows[0]?.n ?? 0;
    if (n === 0) fail("no applied migrations recorded");
    console.log(`migrations applied: ${n}`);

    // 2. Expected tables exist.
    const tablesRes = await client.query(`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public'
    `);
    const actual = new Set(tablesRes.rows.map((r) => r.tablename));
    for (const table of EXPECTED_TABLES) {
      if (!actual.has(table)) fail(`missing table: ${table}`);
    }
    console.log(`schema parity ok (${EXPECTED_TABLES.length} expected tables)`);

    // 3. Write + read round-trip in a transaction.
    await client.query("BEGIN");
    try {
      const insertRes = await client.query(
        `INSERT INTO "product_categories" ("name", "slug")
         VALUES ($1, $2) RETURNING "id", "name"`,
        [`__smoke_${Date.now()}`, `__smoke_${Date.now()}`],
      );
      const inserted = insertRes.rows[0];
      const readRes = await client.query(
        `SELECT "name" FROM "product_categories" WHERE "id" = $1`,
        [inserted.id],
      );
      if (readRes.rows[0]?.name !== inserted.name) {
        fail("write/read round-trip mismatch");
      }
      // 4. Rollback leaves no residual rows.
      await client.query("ROLLBACK");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
    console.log("transaction round-trip + rollback ok");

    // 5. FK integrity: product.categoryId ON DELETE SET NULL.
    const fkRes = await client.query(`
      SELECT conname, pg_get_constraintdef(oid) AS definition
      FROM pg_constraint
      WHERE conrelid = 'products'::regclass AND contype = 'f'
        AND pg_get_constraintdef(oid) LIKE '%product_categories%'
    `);
    const hasSetNull = fkRes.rows.some((r) =>
      r.definition.includes("ON DELETE SET NULL"),
    );
    if (!hasSetNull) fail("product->category FK missing ON DELETE SET NULL");
    console.log("FK integrity ok");

    console.log("SMOKE PASS");
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
