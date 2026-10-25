-- Read-path indexes for the public site and admin lists.
--
-- Prisma cannot express partial or trigram indexes. They are listed in
-- prisma/reviewed-objects.sql; when `prisma migrate dev` proposes dropping
-- them in a generated migration, delete those DROP INDEX lines.
--
-- Not CONCURRENTLY: Prisma runs each migration file as one implicit
-- transaction. At current table sizes the build lock is milliseconds. If a
-- table grows large, run CONCURRENTLY by hand first, then mark this applied.

-- 1. Slugs become unique among live articles. Older rows carry a
--    `<timestamp>-` prefix and are already unique; defensively de-duplicate.
UPDATE "news" AS n
SET "slug" = n."slug" || '-' || n."id"
FROM (
  SELECT "id", row_number() OVER (PARTITION BY "slug" ORDER BY "id") AS rn
  FROM "news"
  WHERE "deleted_at" IS NULL AND "slug" IS NOT NULL
) AS d
WHERE d."id" = n."id" AND d.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_news_slug_live"
  ON "news" ("slug")
  WHERE "deleted_at" IS NULL AND "slug" IS NOT NULL;

-- 2. Public feeds: filtered on published + not deleted, ordered newest first.
CREATE INDEX IF NOT EXISTS "idx_news_public_feed"
  ON "news" ("published_at" DESC, "created_at" DESC, "id" DESC)
  WHERE "deleted_at" IS NULL AND "publication_status" = 'PUBLISHED';

CREATE INDEX IF NOT EXISTS "idx_news_public_feed_by_category"
  ON "news" ("category_id", "published_at" DESC, "created_at" DESC, "id" DESC)
  WHERE "deleted_at" IS NULL AND "publication_status" = 'PUBLISHED';

CREATE INDEX IF NOT EXISTS "idx_products_public_feed"
  ON "products" ("published_at" DESC, "created_at" DESC, "id" DESC)
  WHERE "deleted_at" IS NULL AND "is_active" AND "publication_status" = 'PUBLISHED';

CREATE INDEX IF NOT EXISTS "idx_products_public_feed_by_category"
  ON "products" ("category_id", "published_at" DESC, "created_at" DESC, "id" DESC)
  WHERE "deleted_at" IS NULL AND "is_active" AND "publication_status" = 'PUBLISHED';

-- 3. Admin lists: newest first among live rows.
CREATE INDEX IF NOT EXISTS "idx_news_admin_list"
  ON "news" ("created_at" DESC, "id" DESC) WHERE "deleted_at" IS NULL;

CREATE INDEX IF NOT EXISTS "idx_products_admin_list"
  ON "products" ("created_at" DESC, "id" DESC) WHERE "deleted_at" IS NULL;

-- 4. Substring search (`contains` + insensitive => ILIKE '%q%') via trigrams.
--    On Supabase pg_trgm may already live in the `extensions` schema, so the
--    operator class is resolved from wherever the extension is installed.
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

DO $$
DECLARE
  trgm_schema text;
BEGIN
  SELECT n.nspname INTO trgm_schema
  FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
  WHERE e.extname = 'pg_trgm';

  EXECUTE format(
    'CREATE INDEX IF NOT EXISTS "idx_news_title_trgm" ON "news" USING gin ("title" %I.gin_trgm_ops) WHERE "deleted_at" IS NULL',
    trgm_schema
  );
  EXECUTE format(
    'CREATE INDEX IF NOT EXISTS "idx_products_name_trgm" ON "products" USING gin ("name" %I.gin_trgm_ops) WHERE "deleted_at" IS NULL',
    trgm_schema
  );
END
$$;
