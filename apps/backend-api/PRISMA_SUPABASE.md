# Prisma and Supabase Connection Strategy

This backend keeps TypeORM available while Prisma is introduced incrementally. Prisma is the new migration and server-side ORM foundation.

## Connections

`DATABASE_URL` is the runtime URL. In Vercel and other serverless runtimes, it must point at the Supabase Supavisor transaction pooler on port `6543` using the least-privileged application database role. Keep the runtime role scoped to the tables and routines the API needs.

`DIRECT_URL` is for Prisma CLI workflows only: `prisma db pull`, `prisma migrate dev`, and `prisma migrate deploy`. It must point at a direct or session-pooled Supabase connection that supports DDL, advisory locks, and schema introspection. Do not use the transaction pooler for migrations.

Both URLs should include `sslmode=require`. Keep `DB_SSL=true` while TypeORM code remains in use.

## Limits and Timeouts

Use conservative serverless pooler settings in `DATABASE_URL`, for example `connection_limit=1` and `pool_timeout=20`, then raise them only after load testing. Keep preview, staging, and production credentials distinct so connection budgets can be managed independently.

Prisma Client is exported from `src/config/prisma.ts` as a singleton. It is reused across warm invocations and local hot reloads. Do not instantiate or disconnect a Prisma Client per request.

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
