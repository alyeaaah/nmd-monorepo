-- Patient detail on side-effect reports. Nullable: existing reports have none,
-- and reporters may not know the patient's details.
ALTER TABLE "safety-reports"
  ADD COLUMN "patient_initials" VARCHAR(10),
  ADD COLUMN "patient_age" SMALLINT,
  ADD COLUMN "patient_gender" VARCHAR(20);

ALTER TABLE "safety-reports"
  ADD CONSTRAINT "safety_reports_patient_age_range"
  CHECK ("patient_age" IS NULL OR "patient_age" BETWEEN 0 AND 130);
