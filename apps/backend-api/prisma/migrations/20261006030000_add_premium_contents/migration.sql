CREATE TYPE "premium_content_type_enum" AS ENUM ('ARTICLE', 'VIDEO');

CREATE TYPE "premium_content_access_type_enum" AS ENUM (
  'HCP_ONLY',
  'SUBSCRIPTION',
  'INVITED_HCP'
);

CREATE TYPE "premium_content_copyright_status_enum" AS ENUM (
  'CLEARED_FOR_PUBLICATION',
  'LICENSED',
  'PERMISSION_GRANTED',
  'INTERNAL_USE_ONLY'
);

CREATE TABLE "premium_contents" (
  "id" BIGSERIAL NOT NULL,
  "type" "premium_content_type_enum" NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "author" VARCHAR(160),
  "thumbnail_url" TEXT,
  "thumbnail_public_id" VARCHAR(255),
  "content" TEXT,
  "video_url" TEXT,
  "video_public_id" VARCHAR(255),
  "short_description" TEXT,
  "duration_minutes" INTEGER,
  "reading_time_minutes" INTEGER,
  "access_type" "premium_content_access_type_enum",
  "content_owner" VARCHAR(160),
  "copyright_status" "premium_content_copyright_status_enum",
  "last_reviewed" TIMESTAMPTZ(6),
  "source" VARCHAR(255),
  "publication_status" "publication_status_enum" NOT NULL DEFAULT 'DRAFT',
  "published_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),

  CONSTRAINT "premium_contents_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "idx_premium_contents_deleted_at" ON "premium_contents"("deleted_at");
CREATE INDEX "idx_premium_contents_publication_status" ON "premium_contents"("publication_status");
CREATE INDEX "idx_premium_contents_type" ON "premium_contents"("type");
