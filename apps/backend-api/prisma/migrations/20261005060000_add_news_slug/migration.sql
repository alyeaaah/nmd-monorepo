ALTER TABLE "news" ADD COLUMN "slug" VARCHAR(512);
CREATE INDEX "idx_news_slug" ON "news"("slug");
