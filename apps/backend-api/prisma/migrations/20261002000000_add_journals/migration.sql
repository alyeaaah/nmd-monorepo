-- Create journal_categories table mirroring news_categories.
CREATE TABLE "journal_categories" (
  "id" BIGSERIAL PRIMARY KEY,
  "name" VARCHAR(48) NOT NULL,
  "description" TEXT,
  "status" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6)
);

CREATE INDEX "idx_journal_categories_deleted_at"
  ON "journal_categories"("deleted_at");

-- Create journal access type and copyright status enums.
CREATE TYPE "journal_access_type_enum" AS ENUM (
  'OPEN_ACCESS',
  'HCP_ONLY',
  'SUBSCRIPTION',
  'METADATA_SUMMARY'
);

CREATE TYPE "journal_copyright_status_enum" AS ENUM (
  'COPYRIGHTED',
  'LICENSED',
  'PUBLIC_DOMAIN',
  'PERMISSION_GRANTED'
);

-- Create journals table.
CREATE TABLE "journals" (
  "id" BIGSERIAL NOT NULL,
  "category_id" BIGINT,
  "title" VARCHAR(255) NOT NULL,
  "source_url" VARCHAR(500) NOT NULL,
  "attachments" JSONB NOT NULL DEFAULT '[]',
  "evidence_summary" TEXT NOT NULL,
  "abstract" TEXT NOT NULL,
  "key_points" JSONB NOT NULL DEFAULT '[]',
  "access_type" "journal_access_type_enum" NOT NULL,
  "author_name" VARCHAR(160) NOT NULL,
  "publisher" VARCHAR(160) NOT NULL,
  "copyright_status" "journal_copyright_status_enum" NOT NULL,
  "last_reviewed" TIMESTAMPTZ(6) NOT NULL,
  "publication_status" "publication_status_enum" NOT NULL DEFAULT 'DRAFT',
  "published_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),

  CONSTRAINT "journals_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fk_journals_category" FOREIGN KEY ("category_id") REFERENCES "journal_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "idx_journals_category" ON "journals"("category_id");
CREATE INDEX "idx_journals_deleted_at" ON "journals"("deleted_at");
CREATE INDEX "idx_journals_publication_status" ON "journals"("publication_status");
