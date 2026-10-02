-- Create news_categories table mirroring product_categories.
CREATE TABLE "news_categories" (
  "id" BIGSERIAL PRIMARY KEY,
  "name" VARCHAR(48) NOT NULL,
  "description" TEXT,
  "status" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6)
);

CREATE INDEX "idx_news_categories_deleted_at"
  ON "news_categories"("deleted_at");
