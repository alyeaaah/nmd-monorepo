# Prisma Product Catalog Migration

Issue #50 moves product categories, products, product images, and product warnings from TypeORM to Prisma.

## ID Handling

PostgreSQL `BIGINT` identifiers stay as Prisma `bigint` values inside persistence code. DTO mappers convert every catalog ID to a string before JSON serialization, and incoming validated string IDs are parsed with `BigInt()` before Prisma queries.

## Transactions and Concurrency

Product create, update, publish, child-collection replacement, image attachment, and category soft deletion run in Prisma transactions. Product update and publish use an atomic `updateMany` predicate with `id`, `deleted_at IS NULL`, and optional `updated_at = expectedUpdatedAt` so stale writes return the existing HTTP 409 contract without a read-then-write race.

Product images and warnings are replaced all-or-nothing inside the same transaction as the product update. Category deletion locks the category row and refuses deletion when live products still reference it.
