# Database Migration & Production Rollout Runbook

This runbook describes how database migrations are safely delivered and how
production rollouts are gated. It complements the automated
`.github/workflows/database-migration.yml` workflow.

## Connection topology

| Purpose            | Connection string                    | Notes |
| ------------------ | ------------------------------------ | ----- |
| Migrations (DDL)   | `DIRECT_URL` (direct/session)        | Supports DDL + advisory locks + `pg_dump`. Never the transaction pooler. |
| Runtime (Vercel)   | `DATABASE_URL` (Supavisor pooler)    | Transaction pooler with least-privileged app role. |

The `prisma.config.ts` refuses migration commands (`migrate deploy`, `db pull`,
`migrate dev`, `migrate reset`, `migrate resolve`, `studio`) when `DIRECT_URL`
is absent. The workflow always runs migrations with `DIRECT_URL` set to the
environment's `MIGRATION_DATABASE_URL` secret.

## Environment mapping

| Trigger            | Environment      | Migration?                       |
| ------------------ | ---------------- | -------------------------------- |
| Pull request       | preview          | No — preflight/validate only.    |
| Push to `develop`  | staging          | Yes — automatic.                 |
| Manual dispatch    | staging/prod     | Yes — manual selection.          |
| Push to `main`     | production        | Yes — manual approval gate.      |

Production requires the configured GitHub Environment approval gate (see
repository Settings → Environments → `production` → Required reviewers).

## Migration sequencing (expand → migrate → contract)

1. **Expand** — add new columns/tables in a backward-compatible way (nullable or
   with defaults). Deploy the migration.
2. **Migrate** — backfill/transform data. Deploy the application that reads the
   new shape.
3. **Contract** — drop the old columns/tables only after the new application is
   stable and no code references the old shape.

Never combine expand+contract into a single migration that a running
application cannot tolerate. This keeps application rollback possible.

## Concurrency

A per-environment concurrency group (`db-migrate-<env>`) guarantees only one
migration can target an environment at a time. Concurrent triggers queue until
the in-flight run finishes; because `prisma migrate deploy` is idempotent, a
queued run is effectively a no-op.

## Preflight & post-migration gates

- **Preflight** (before migrate): `prisma validate`, `prisma generate`,
  TypeScript type-check, `prisma:preflight` (connectivity + drift policy +
  expected table/FK shape), and a `pg_dump` backup checkpoint.
- **Migrate**: `prisma migrate deploy`.
- **Post-migration**: `test:smoke` (`scripts/db-smoke.ts`) verifies migration
  history, schema parity, a transactional write/read round-trip, rollback
  atomicity, and FK integrity.

Any failed gate blocks application promotion.

## Secrets & masking

Connection strings live only in GitHub Environment secrets
(`MIGRATION_DATABASE_URL`). The scripts parse them programmatically and never
print them. `pg_dump` credentials are embedded in the URL and passed via
`--dbname`; `PGPASSWORD` is explicitly unset to avoid leaking into logs.

## Failure handling & restore

1. A failed migration does not promote the application (the workflow gates it).
2. The pre-migration backup artifact (`db-backup-<env>`) is uploaded on every
   run (even on failure via `if: always()`).
3. To restore: download the artifact and apply it against the target database
   using `psql` against `DIRECT_URL`, then re-run the migration with the fix.

### Staging restore drill

Perform and document one restore in staging before any production rollout:

```bash
# From the backend-api directory, with DIRECT_URL pointing at staging.
psql "$DIRECT_URL" -f backups/pre-migration-<timestamp>.sql
pnpm --filter backend-api prisma:migrate:deploy
pnpm --filter backend-api test:smoke
```

## Application rollback

Because migrations follow expand→migrate→contract, rolling back the application
to the previous release does not require rolling back the database: the previous
code tolerates the expanded schema. Roll back the Vercel deployment (or
re-deploy the prior commit), not the database.

## Owners & rollback window

- **Owners**: backend maintainers (see repository CODEOWNERS / team).
- **Rollback window**: production migrations are run during a maintainer-attended
  window; the restore drill must have been completed in staging in the same
  sprint.

## Out of scope

- Automatic deletion of preview databases.
- Destructive production schema resets.
