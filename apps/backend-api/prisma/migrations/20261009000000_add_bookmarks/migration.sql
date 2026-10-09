CREATE TYPE "bookmark_content_type_enum" AS ENUM (
  'NEWS',
  'PREMIUM_CONTENT',
  'JOURNAL'
);

CREATE TABLE "bookmarks" (
  "id" BIGSERIAL NOT NULL,
  "user_id" UUID NOT NULL,
  "content_type" "bookmark_content_type_enum" NOT NULL,
  "content_id" BIGINT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),

  CONSTRAINT "bookmarks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fk_bookmarks_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "uq_bookmarks_user_content"
  ON "bookmarks"("user_id", "content_type", "content_id")
  WHERE "deleted_at" IS NULL;

CREATE INDEX "idx_bookmarks_user"
  ON "bookmarks"("user_id");

CREATE INDEX "idx_bookmarks_content"
  ON "bookmarks"("content_type", "content_id");

CREATE INDEX "idx_bookmarks_created_at"
  ON "bookmarks"("created_at");

CREATE INDEX "idx_bookmarks_deleted_at"
  ON "bookmarks"("deleted_at");
