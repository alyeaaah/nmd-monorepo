# Prisma Baseline Runbook

## Fresh Database

1. Create an empty disposable PostgreSQL database.
2. Set `DIRECT_URL` to the direct or session-pooled migration connection.
3. Run `pnpm --filter backend-api prisma:migrate:deploy`.
4. Run `pnpm --filter backend-api prisma:seed`.
5. Run `pnpm --filter backend-api prisma:preflight`.

The seed is idempotent and may be rerun. It owns RBAC/bootstrap rows only; mutable application data and credentials do not belong in migrations or seed code.

## Existing Database

1. Take a full backup and restore it into a non-production clone.
2. Run `pnpm --filter backend-api prisma:preflight` against the clone.
3. Compare row counts for `users`, `roles`, `permissions`, `user_roles`, `role_permissions`, and product tables.
4. Verify the product-category FK is a single `ON DELETE SET NULL` constraint named `fk_products_category`.
5. Mark the baseline as applied without running create statements:
   `pnpm --filter backend-api prisma:migrate:resolve:baseline`.
6. Run `pnpm --filter backend-api prisma:seed`.
7. Run `pnpm --filter backend-api prisma:migrate:deploy` and confirm there are no pending migrations.

Keep `typeorm_migrations` during the rollback window. Prisma uses `_prisma_migrations`; the two histories must remain available for audit until TypeORM rollback is no longer needed.

## Rollback Boundaries

Never run `prisma migrate reset` against shared, staging, or production databases.

For an existing database, rollback is backup restore plus removing the Prisma baseline marker from the clone if needed. For a fresh disposable database, drop and recreate the database.

Before production baselining, test backup restore on a sanitized populated clone and record row counts, enum values, key RBAC assignments, constraints, and indexes before and after the baseline marker is applied.
