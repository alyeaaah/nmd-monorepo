CREATE TABLE "journal_reads" (
  "user_id" UUID NOT NULL,
  "journal_id" BIGINT NOT NULL,
  "read_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "journal_reads_pkey" PRIMARY KEY ("user_id", "journal_id"),
  CONSTRAINT "journal_reads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "journal_reads_journal_id_fkey" FOREIGN KEY ("journal_id") REFERENCES "journals"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "journal_reads_journal_id_idx" ON "journal_reads"("journal_id");
