-- Existing databases may have the Prisma baseline marked as applied without
-- having these product publication columns from the legacy migration set.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typname = 'publication_status_enum'
  ) THEN
    CREATE TYPE "publication_status_enum" AS ENUM ('DRAFT', 'PUBLISHED');
  END IF;
END $$;

ALTER TABLE "products"
  ADD COLUMN IF NOT EXISTS "publication_status" "publication_status_enum" NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN IF NOT EXISTS "published_at" TIMESTAMPTZ(6);

CREATE INDEX IF NOT EXISTS "idx_products_publication_status"
  ON "products"("publication_status");
