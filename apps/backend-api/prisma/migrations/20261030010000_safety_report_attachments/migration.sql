-- Supporting files uploaded with public safety reports.
CREATE TABLE "safety-report-attachments" (
    "id" BIGSERIAL NOT NULL,
    "safety_report_id" BIGINT NOT NULL,
    "storage_public_id" VARCHAR(255) NOT NULL,
    "resource_type" VARCHAR(10) NOT NULL,
    "format" VARCHAR(10) NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "safety-report-attachments_pkey" PRIMARY KEY ("id")
);

-- One stored file can belong to one report only (blocks token replay).
CREATE UNIQUE INDEX "uq_safety_report_attachments_public_id" ON "safety-report-attachments"("storage_public_id");

CREATE INDEX "idx_safety_report_attachments_report" ON "safety-report-attachments"("safety_report_id");

ALTER TABLE "safety-report-attachments"
  ADD CONSTRAINT "fk_safety_report_attachments_report"
  FOREIGN KEY ("safety_report_id") REFERENCES "safety-reports"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
