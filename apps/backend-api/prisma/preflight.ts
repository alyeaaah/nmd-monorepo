import "dotenv/config";
import { readdir, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { Client } from "pg";

// Snapshot of the public relations created by the migration chain. Update it
// when migrations change this inventory. Supabase-managed schemas are separate.
const tables = [
  "_prisma_migrations", "authz_state", "contact-submissions", "contact_deliveries", "contact_delivery_attempts", "contact_delivery_resolutions", "dosage_forms",
  "catalog_settings", "homepage_lead", "media_assets", "media_registry_state", "news_media_references", "news", "news_categories", "news_revisions", "news_ai_generations", "news_ai_revision_sources", "news_review_decisions", "news_scheduled_releases", "news_breaking_placement", "news_author_profiles", "news_topics", "news_revision_topics", "news_public_search", "news_publication_events", "publication_attempts", "permissions", "product_categories", "product_images",
  "product_warnings", "products", "role_permissions", "roles", "public_account_decisions", "user_profiles",
  "user_roles", "users",
];
const sequences = [
  "contact-submissions_id_seq", "news_categories_id_seq", "news_id_seq", "news_publication_events_id_seq",
  "product_categories_id_seq", "product_images_id_seq",
  "product_warnings_id_seq", "products_id_seq",
];
const expected = new Set([
  ...tables.map((name) => `r:${name}`),
  ...sequences.map((name) => `S:${name}`),
]);

// Verified staged prefix before release lockdown, frozen independently of the
// final integrated checkout's inventory. Unknown migration prefixes fail closed.
const stagePrefixTables = [
  "_prisma_migrations", "authz_state", "contact-submissions", "dosage_forms",
  "homepage_lead", "media_assets", "media_registry_state", "news_media_references", "news", "news_categories", "news_revisions", "news_review_decisions", "news_publication_events", "permissions", "product_categories", "product_images",
  "product_warnings", "products", "role_permissions", "roles", "user_profiles",
  "user_roles", "users",
];
const stagePrefixSequences = [
  "contact-submissions_id_seq", "news_categories_id_seq", "news_id_seq", "news_publication_events_id_seq",
  "product_categories_id_seq", "product_images_id_seq",
  "product_warnings_id_seq", "products_id_seq",
];
const stagePrefixInventory = new Set([
  ...stagePrefixTables.map((name) => `r:${name}`),
  ...stagePrefixSequences.map((name) => `S:${name}`),
]);

// Owner-integrated catalog visibility prefix at staging 4830d2d.
const catalogPrefixInventory = new Set([...stagePrefixInventory, "r:catalog_settings"]);

// Exact integrated 50-migration prefix before the additive release lockdown.
const releasePrefixInventory = new Set([...catalogPrefixInventory,
  "r:public_account_decisions", "r:contact_deliveries", "r:contact_delivery_attempts",
  "r:contact_delivery_resolutions", "r:publication_attempts", "r:news_ai_generations",
  "r:news_ai_revision_sources",
]);

const schedulerPrefixInventory = new Set([...releasePrefixInventory, "r:news_scheduled_releases"]);
const breakingPrefixInventory = new Set([...schedulerPrefixInventory, "r:news_breaking_placement"]);

const authorPrefixInventory = new Set([...breakingPrefixInventory, "r:news_author_profiles"]);

const topicPrefixInventory = new Set([...authorPrefixInventory, "r:news_topics", "r:news_revision_topics"]);

const searchPrefixInventory = new Set([...topicPrefixInventory, "r:news_public_search"]);

const baselineMigration = "20261001000000_baseline_existing_schema";
const baselineInventory = new Set([
  ...["_prisma_migrations", "users", "roles", "permissions", "staff_profiles",
    "user_roles", "role_permissions", "product_categories", "products",
    "product_images", "product_warnings"].map((name) => `r:${name}`),
  ...["product_categories", "products", "product_images", "product_warnings"]
    .map((name) => `S:${name}_id_seq`),
]);

async function verifyHistory(client: Client, requireMigrated: boolean) {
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
  const last=rows.at(-1)?.migration_name;
  const prefixInventory = !requireMigrated && rows.length < folders.length
    ? (rows.length===1 && last===baselineMigration ? baselineInventory :
       last==="20261231120000_general_catalog_eligibility" ? stagePrefixInventory :
       last==="20261231130000_catalog_visibility" ? catalogPrefixInventory :
       rows.length===50 && last==="20270101071000_ai_history_audit" ? releasePrefixInventory :
       rows.length===51 && last==="20270101080000_release_runtime_lockdown" ? releasePrefixInventory :
       rows.length===52 && last==="20270101090000_news_scheduler_actor" ? releasePrefixInventory :
       rows.length===53 && last==="20270101090100_news_scheduled_releases" ? schedulerPrefixInventory :
       rows.length===54 && last==="20270101100000_news_breaking_placement" ? breakingPrefixInventory :
       rows.length===55 && last==="20270101110000_news_author_profiles" ? authorPrefixInventory :
       rows.length===56 && last==="20270101120000_news_topics" ? topicPrefixInventory :
       rows.length===57 && last==="20270101130000_public_news_search" ? searchPrefixInventory : null)
    : null;
  if (folders.length === 0 || (rows.length !== folders.length && !prefixInventory)) {
    throw new Error("Expected the complete migration ledger for this checkout. Review partial or legacy targets separately.");
  }
  for (const [index, folder] of folders.slice(0, rows.length).entries()) {
    const row = rows[index];
    const sql = await readFile(join(directory, folder, "migration.sql"));
    const checksum = createHash("sha256").update(sql).digest("hex");
    if (row.migration_name !== folder || !row.finished || row.rolled_back || row.checksum !== checksum) {
      throw new Error(`Migration ledger differs from this checkout at ${folder}. Stop and review the target history.`);
    }
  }
  return prefixInventory ?? expected;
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

  if (!relations.some(({ name, kind }) => name === "_prisma_migrations" && kind === "r")) {
    throw new Error("Nonempty public schema has no Prisma migration ledger.");
  }
  const expectedRelations = await verifyHistory(client, requireMigrated);
  const actual = new Set(relations.map(({ kind, name }) => `${kind}:${name}`));
  const missing = [...expectedRelations].filter((name) => !actual.has(name));
  const unexpected = [...actual].filter((name) => !expectedRelations.has(name));
  if (missing.length > 0 || unexpected.length > 0) {
    throw new Error(`Public relation inventory differs. Missing: ${missing.join(", ") || "none"}. Unexpected: ${unexpected.join(", ") || "none"}.`);
  }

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
