CREATE TYPE "product_type_enum" AS ENUM ('internal', 'external');

ALTER TABLE "products"
  ADD COLUMN "type" "product_type_enum" NOT NULL DEFAULT 'internal';

-- Existing products are internal; the column default already backfills them,
-- this keeps the intent explicit.
UPDATE "products" SET "type" = 'internal' WHERE "type" IS DISTINCT FROM 'internal';

CREATE INDEX "idx_products_type" ON "products"("type");
