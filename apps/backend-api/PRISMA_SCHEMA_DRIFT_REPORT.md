# Prisma Schema Drift Report

Issue #46 models the current backend schema for Prisma while TypeORM remains in place.

## Source Review

- Supabase live introspection: blocked locally until an isolated Supabase `DIRECT_URL` is provided.
- TypeORM entities: reviewed all nine entity classes under `src/entities`.
- TypeORM migrations: reviewed migrations `1790101854309` through `1790788144000`.
- Prisma schema: committed in `prisma/schema.prisma`.

## Resolutions

| Area | Difference | Resolution |
| --- | --- | --- |
| `user_roles` | TypeORM exposes this as an implicit many-to-many join table. | Prisma models it explicitly as `UserRole` with `@@map("user_roles")`, composite primary key `PK_user_roles`, and both FK indexes. |
| `role_permissions` | Existing table uses a composite key and restrictive permission FK. | Prisma preserves `@@id([roleId, permissionCode])`, table mapping, cascade role delete, and restrictive permission delete. |
| Product category FK | Initial migration created an unnamed restricting FK; publication migration attempted to drop `fk_products_category` and add `ON DELETE SET NULL`. | Prisma models `categoryId` as nullable with `onDelete: SetNull`. `prisma/reviewed-objects.sql` includes repair SQL to remove stale duplicate/restricting constraints and create one named FK. |
| Check constraints | Prisma cannot define check constraints. | `CHK_permissions_action`, `CHK_permissions_code`, and `CHK_staff_profiles_onboarding_state` are inventoried in `prisma/reviewed-objects.sql` and must remain enforced in the database. |
| Partial soft-delete indexes | Prisma cannot represent the `WHERE deleted_at IS NULL` predicates. | The indexes are listed in `prisma/reviewed-objects.sql`. Prisma keeps plain index declarations only as discoverability hints, not as replacement DDL. |
| Product dosages GIN index | Prisma cannot express the JSONB GIN index. | `idx_products_dosages` is listed in `prisma/reviewed-objects.sql`. |
| `updated_at` ownership | TypeORM decorators currently update timestamps during writes; Prisma `@updatedAt` would introduce a second writer during migration. | Prisma intentionally does not use `@updatedAt`. During transition, application services/TypeORM remain responsible for `updated_at`; revisit after TypeORM removal. |
| UUID defaults | Migrations use `gen_random_uuid()` from `pgcrypto`. | Prisma uses `@default(dbgenerated("gen_random_uuid()"))` and `reviewed-objects.sql` keeps `pgcrypto` inventory. |
| PostgreSQL enums | Product migrations create three PostgreSQL enum types. | Prisma models `dosage_form_enum`, `publication_status_enum`, and `warning_status_enum` directly. |
| Legacy camel-case columns | User auth migrations created columns such as `passwordHash` and `googleId`. | Prisma preserves exact names with `@map`. |

## Live Database Follow-Up

Run these against an isolated Supabase copy before applying a Prisma baseline:

```sql
SELECT conname, confdeltype, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'products'::regclass
  AND contype = 'f';

SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN (
    'product_categories',
    'products',
    'product_images',
    'product_warnings',
    'staff_profiles',
    'user_roles',
    'role_permissions'
  )
ORDER BY tablename, indexname;
```

Then run `pnpm --filter backend-api prisma:introspect` with `DIRECT_URL` and diff the temporary pull against `prisma/schema.prisma`.
