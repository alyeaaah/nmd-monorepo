-- Admin comments under a status change in a safety report's history.
-- CreateTable
CREATE TABLE "safety-reports-log-comments" (
    "id" BIGSERIAL NOT NULL,
    "log_id" BIGINT NOT NULL,
    "author_id" UUID,
    "author_name" VARCHAR(255),
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "safety-reports-log-comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_safety_reports_log_comments_log" ON "safety-reports-log-comments"("log_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_safety_reports_log_comments_author" ON "safety-reports-log-comments"("author_id");

-- AddForeignKey
ALTER TABLE "safety-reports-log-comments" ADD CONSTRAINT "fk_safety_reports_log_comments_log" FOREIGN KEY ("log_id") REFERENCES "safety-reports-logs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "safety-reports-log-comments" ADD CONSTRAINT "fk_safety_reports_log_comments_author" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

