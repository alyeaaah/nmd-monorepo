# Prisma and Supabase Connection Strategy

Prisma is the migration tool and the only server-side ORM.

## Connections

`DATABASE_URL` is the runtime URL. In Vercel and other serverless runtimes, it must point at the Supabase Supavisor transaction pooler on port `6543` using the least-privileged application database role. Keep the runtime role scoped to the tables and routines the API needs.

`DIRECT_URL` is for Prisma CLI workflows only: `prisma db pull`, `prisma migrate dev`, and `prisma migrate deploy`. It must point at a direct or session-pooled Supabase connection that supports DDL, advisory locks, and schema introspection. Do not use the transaction pooler for migrations.

Both URLs should include `sslmode=require`. Keep `DB_SSL=true` while TypeORM code remains in use.

## Limits and Timeouts

The API uses the `@prisma/adapter-pg` driver adapter, so pooling is owned by `pg`, not Prisma: `connection_limit` / `pool_timeout` in `DATABASE_URL` are **ignored**. Pool size is `DB_POOL_MAX` (default 3) per serverless instance, configured in `src/config/prisma.ts`; Supavisor (transaction mode, port 6543) multiplexes instances. Keep preview, staging and production credentials distinct so connection budgets can be managed independently.

Prisma Client is exported from `src/config/prisma.ts` as a singleton cached on `globalThis`. It is reused across warm invocations and local hot reloads. Do not instantiate or disconnect a Prisma Client per request.

Interactive transactions go through `runInTransaction` (`src/config/transaction.ts`), which retries serialization failures and deadlocks with jittered backoff. Callbacks must not perform non-database side effects (they can run more than once).

## Regions

Selected default pairing:

- Supabase: Southeast Asia, Singapore (`ap-southeast-1`).
- Vercel Functions: Singapore (`sin1`) when available.

Keep preview and staging in the closest available region to production unless a test requires isolation elsewhere. If the production Supabase project is moved, update the Vercel function region in the same deployment change.

## Commands

- `pnpm --filter backend-api prisma:generate`
- `pnpm --filter backend-api prisma:validate`
- `pnpm --filter backend-api prisma:format`
- `pnpm --filter backend-api prisma:introspect`
- `pnpm --filter backend-api prisma:migrate:dev`
- `pnpm --filter backend-api prisma:migrate:deploy`
- `pnpm --filter backend-api prisma:studio`
