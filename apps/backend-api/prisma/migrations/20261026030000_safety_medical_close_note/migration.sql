-- Closing a Medical Information ticket records an admin note, who closed it
-- and when (TC-CRMI-04). Additive and nullable: existing rows are untouched.
-- Rollback:
--   ALTER TABLE "safety-reports-medical"
--     DROP CONSTRAINT IF EXISTS "fk_safety_reports_medical_closed_by",
--     DROP COLUMN IF EXISTS "close_note", DROP COLUMN IF EXISTS "closed_at",
--     DROP COLUMN IF EXISTS "closed_by", DROP COLUMN IF EXISTS "closed_by_name";
ALTER TABLE "safety-reports-medical"
  ADD COLUMN "close_note" TEXT,
  ADD COLUMN "closed_at" TIMESTAMPTZ(6),
  ADD COLUMN "closed_by" UUID,
  ADD COLUMN "closed_by_name" VARCHAR(255);

ALTER TABLE "safety-reports-medical"
  ADD CONSTRAINT "fk_safety_reports_medical_closed_by"
  FOREIGN KEY ("closed_by") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE NO ACTION;
