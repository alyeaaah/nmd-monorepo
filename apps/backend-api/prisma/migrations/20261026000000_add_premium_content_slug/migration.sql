-- Shareable slug for premium content: "<slugified-title>-<unix-seconds>".
-- Generated once at creation and never changed on title edits, so shared
-- links stay valid. The app generates new values (premium-contents.service.ts);
-- this backfill mirrors that format for existing rows.

ALTER TABLE "premium_contents" ADD COLUMN "slug" VARCHAR(255);

WITH base AS (
  SELECT
    "id",
    COALESCE(
      NULLIF(
        trim(BOTH '-' FROM left(
          trim(BOTH '-' FROM regexp_replace(lower("title"), '[^a-z0-9]+', '-', 'g')),
          200
        )),
        ''
      ),
      'content'
    ) || '-' || floor(extract(epoch FROM "created_at"))::bigint AS candidate
  FROM "premium_contents"
),
ranked AS (
  SELECT "id", candidate, row_number() OVER (PARTITION BY candidate ORDER BY "id") AS rn
  FROM base
)
UPDATE "premium_contents" AS p
SET "slug" = r.candidate || CASE WHEN r.rn > 1 THEN '-' || r.rn ELSE '' END
FROM ranked AS r
WHERE r."id" = p."id";

ALTER TABLE "premium_contents" ALTER COLUMN "slug" SET NOT NULL;

-- Global (not "live only") uniqueness: a slug is never reused, even after a
-- soft delete, so an old shared link can never resolve to different content.
CREATE UNIQUE INDEX "uq_premium_contents_slug" ON "premium_contents" ("slug");
