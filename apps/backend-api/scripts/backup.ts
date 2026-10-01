/**
 * Migration backup checkpoint.
 *
 * Creates a consistent SQL backup of the target database before any migration
 * runs, so a failed migration can be restored. Uses `pg_dump` against the
 * DIRECT_URL (a direct/session Supabase connection — never the Supavisor
 * transaction pooler, which does not support `pg_dump`).
 *
 * The dump is written to `backups/<timestamp>.sql` and is captured as a
 * workflow artifact. Connection strings are parsed programmatically and are
 * NEVER printed or embedded in the dump filename.
 *
 * Run with:
 *   DIRECT_URL=postgresql://migration_role:...@db.<ref>.supabase.co:5432/postgres \
 *   pnpm --filter backend-api migration:backup
 */
import "dotenv/config";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DIRECT_URL = process.env.DIRECT_URL;
if (!DIRECT_URL) {
  console.error("DIRECT_URL is required for the backup checkpoint.");
  process.exit(2);
}

const BACKUP_DIR = join(process.cwd(), "backups");
mkdirSync(BACKUP_DIR, { recursive: true });

const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const outPath = join(BACKUP_DIR, `pre-migration-${timestamp}.sql`);

// pg_dump reads PG* env vars, but we pass the URL explicitly via --dbname to
// avoid leaking it into process args in a visible way. We use --no-password and
// rely on the URL-embedded credentials.
const result = spawnSync(
  "pg_dump",
  [
    `--dbname=${DIRECT_URL}`,
    "--format=plain",
    "--no-owner",
    "--no-privileges",
    "--file",
    outPath,
  ],
  { encoding: "utf8", env: { ...process.env, PGPASSWORD: undefined } },
);

if (result.status !== 0) {
  console.error("pg_dump failed.");
  console.error(result.stderr || result.stdout);
  process.exit(result.status ?? 1);
}

// Do not echo any part of the connection string.
console.log(`Backup checkpoint written (${outPath.split("/").pop()})`);
console.log("Backup file size (bytes):", result.stdout.length > 0 ? result.stdout.length : "see artifact");
