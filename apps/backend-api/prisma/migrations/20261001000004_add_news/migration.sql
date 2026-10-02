CREATE TABLE "news" (
  "id" BIGSERIAL NOT NULL,
  "category_id" BIGINT,
  "title" VARCHAR(255) NOT NULL,
  "author" VARCHAR(120),
  "thumbnail_url" TEXT,
  "thumbnail_public_id" VARCHAR(255),
  "content" TEXT,
  "publication_status" "publication_status_enum" NOT NULL DEFAULT 'DRAFT',
  "published_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),

  CONSTRAINT "news_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fk_news_category" FOREIGN KEY ("category_id") REFERENCES "news_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "idx_news_category" ON "news"("category_id");
CREATE INDEX "idx_news_deleted_at" ON "news"("deleted_at");
CREATE INDEX "idx_news_publication_status" ON "news"("publication_status");
