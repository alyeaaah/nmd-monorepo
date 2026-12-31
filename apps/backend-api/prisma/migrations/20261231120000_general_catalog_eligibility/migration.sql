-- All existing products remain unreviewed and ineligible for the general
-- public catalog. Do not classify by legacy internal/external product type
-- or infer a general description from clinical content.
ALTER TABLE "products"
  ADD COLUMN "description" TEXT,
  ADD COLUMN "catalog_eligible" BOOLEAN NOT NULL DEFAULT FALSE;
