import "dotenv/config";
import { readdir, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { Client } from "pg";

// Snapshot of the public relations created by the migration chain. Update it
// when migrations change this inventory. Supabase-managed schemas are separate.
const tables = [
  "_prisma_migrations", "authz_state", "contact-submissions", "dosage_forms",
  "news", "news_categories", "permissions", "product_categories", "product_images",
  "product_warnings", "products", "role_permissions", "roles", "user_profiles",
  "user_roles", "users",
];
const sequences = [
  "contact-submissions_id_seq", "news_categories_id_seq", "news_id_seq",
  "product_categories_id_seq", "product_images_id_seq",
  "product_warnings_id_seq", "products_id_seq",
];
const expected = new Set([
  ...tables.map((name) => `r:${name}`),
  ...sequences.map((name) => `S:${name}`),
]);

async function verifyHistory(client: Client) {
  const directory = join(__dirname, "migrations");
  const folders = (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const { rows } = await client.query<{
    migration_name: string;
    checksum: string;
    finished: boolean;
    rolled_back: boolean;
  }>(`
    SELECT migration_name, checksum, finished_at IS NOT NULL AS finished,
      rolled_back_at IS NOT NULL AS rolled_back
    FROM public._prisma_migrations
    ORDER BY migration_name
  `);
  if (folders.length === 0 || rows.length !== folders.length) {
    throw new Error("Expected the complete migration ledger for this checkout. Review partial or legacy targets separately.");
  }
  for (const [index, folder] of folders.entries()) {
    const row = rows[index];
    const sql = await readFile(join(directory, folder, "migration.sql"));
    const checksum = createHash("sha256").update(sql).digest("hex");
    if (row.migration_name !== folder || !row.finished || row.rolled_back || row.checksum !== checksum) {
      throw new Error(`Migration ledger differs from this checkout at ${folder}. Stop and review the target history.`);
    }
  }
}

async function verifyTarget(client: Client, requireMigrated: boolean) {
  const { rows: [schema] } = await client.query<{ present: boolean }>(`
    SELECT to_regnamespace('public') IS NOT NULL AS present
  `);
  if (!schema.present) throw new Error("Expected the public schema.");

  const { rows: relations } = await client.query<{ name: string; kind: string }>(`
    SELECT relname AS name, relkind AS kind
    FROM pg_class
    WHERE relnamespace = 'public'::regnamespace
      AND relkind IN ('r', 'p', 'S', 'v', 'm', 'f', 'c')
    ORDER BY relname
  `);
  if (relations.length === 0) {
    const { rows: [objects] } = await client.query<{ present: boolean }>(`
      SELECT EXISTS (
        SELECT 1 FROM pg_proc p
        WHERE p.pronamespace = 'public'::regnamespace
          AND NOT EXISTS (
            SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass
              AND d.objid = p.oid AND d.deptype = 'e'
          )
        UNION ALL
        SELECT 1 FROM pg_type t
        WHERE t.typnamespace = 'public'::regnamespace AND t.typtype IN ('d', 'e', 'r')
          AND NOT EXISTS (
            SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_type'::regclass
              AND d.objid = t.oid AND d.deptype = 'e'
          )
      ) AS present
    `);
    if (objects.present) throw new Error("Public schema has custom routines or types. Review before bootstrapping.");
    if (requireMigrated) throw new Error("Target is empty. Expected a migrated public schema.");
    console.log("PREFLIGHT PASS: empty public schema (bootstrap)");
    return;
  }

  const actual = new Set(relations.map(({ kind, name }) => `${kind}:${name}`));
  const missing = [...expected].filter((name) => !actual.has(name));
  const unexpected = [...actual].filter((name) => !expected.has(name));
  if (missing.length > 0 || unexpected.length > 0) {
    throw new Error(`Public relation inventory differs. Missing: ${missing.join(", ") || "none"}. Unexpected: ${unexpected.join(", ") || "none"}.`);
  }
  await verifyHistory(client);

  const { rows: productFks } = await client.query<{ conname: string; delete_rule: string }>(`
    SELECT conname, confdeltype AS delete_rule
    FROM pg_constraint
    WHERE conrelid = to_regclass('public.products')
      AND confrelid = to_regclass('public.product_categories')
      AND contype = 'f'
      AND conkey = ARRAY[(
        SELECT attnum FROM pg_attribute
        WHERE attrelid = conrelid AND attname = 'category_id' AND NOT attisdropped
      )]
      AND confkey = ARRAY[(
        SELECT attnum FROM pg_attribute
        WHERE attrelid = confrelid AND attname = 'id' AND NOT attisdropped
      )]
  `);
  if (
    productFks.length !== 1 ||
    productFks[0].conname !== "fk_products_category" ||
    productFks[0].delete_rule !== "n"
  ) throw new Error("Expected fk_products_category with ON DELETE SET NULL.");

  console.log("PREFLIGHT PASS: migration checksums, public relations and product category FK");
}

async function main() {
  const connectionString = process.env.DIRECT_URL;
  if (!connectionString) throw new Error("DIRECT_URL is required for preflight");
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== "--require-migrated")) {
    throw new Error("Usage: prisma:preflight [--require-migrated]");
  }
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await verifyTarget(client, args[0] === "--require-migrated");
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Migration preflight failed");
  process.exitCode = 1;
});
