# Prisma Auth and RBAC Migration

Issue #49 moves auth, authorization, roles, permissions, and staff persistence from TypeORM to Prisma while keeping the existing JWT and API contracts.

## Concurrency Strategy

TypeORM pessimistic locks are replaced with Prisma interactive transactions at `Serializable` isolation plus reviewed row locks where invariants depend on current rows:

- Role update/delete locks the target role with `SELECT ... FOR UPDATE`.
- Staff role/status mutations lock reserved role rows in deterministic name order.
- Staff mutations lock the target user row before checking last-admin and last-super-admin invariants.
- Invitation acceptance locks the matching staff profile row before consuming the invitation token.

Unique database errors are mapped to stable API conflicts. The migrated modules intentionally select relation data needed for DTOs and authorization, but response mappers never include password, reset-token, or invitation-token hashes.

## Verification Notes

`pnpm --filter backend-api test` runs the non-database tests locally. The RBAC integration suite remains available behind `RBAC_TEST_DATABASE=1` and should be run against an isolated Prisma-baselined PostgreSQL database before merging this migration.
