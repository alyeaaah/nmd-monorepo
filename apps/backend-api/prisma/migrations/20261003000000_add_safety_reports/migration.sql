CREATE TYPE "safety_report_type_enum" AS ENUM ('side-effect', 'quality-issue');
CREATE TYPE "safety_report_status_enum" AS ENUM ('new', 'in-progress', 'closed');
CREATE TYPE "safety_medical_status_enum" AS ENUM ('new', 'responded', 'awaiting-response');

CREATE TABLE "safety-reports" (
  "id" BIGSERIAL PRIMARY KEY,
  "type" "safety_report_type_enum" NOT NULL,
  "status" "safety_report_status_enum" NOT NULL DEFAULT 'new',
  "reporter_type" VARCHAR(80),
  "full_name" VARCHAR(160) NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "phone" VARCHAR(64),
  "product_name" VARCHAR(255) NOT NULL,
  "batch_number" VARCHAR(120),
  "description" TEXT NOT NULL,
  "consent" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "safety-reports-logs" (
  "id" BIGSERIAL PRIMARY KEY,
  "safety_report_id" BIGINT NOT NULL,
  "from_status" "safety_report_status_enum",
  "to_status" "safety_report_status_enum" NOT NULL,
  "note" TEXT,
  "actor_id" UUID,
  "actor_name" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fk_safety_reports_logs_report"
    FOREIGN KEY ("safety_report_id")
    REFERENCES "safety-reports"("id")
    ON DELETE CASCADE,
  CONSTRAINT "fk_safety_reports_logs_actor"
    FOREIGN KEY ("actor_id")
    REFERENCES "users"("id")
    ON DELETE SET NULL
);

CREATE TABLE "safety-reports-medical" (
  "id" BIGSERIAL PRIMARY KEY,
  "status" "safety_medical_status_enum" NOT NULL DEFAULT 'new',
  "reporter_type" VARCHAR(80),
  "full_name" VARCHAR(160) NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "phone" VARCHAR(64),
  "product_name" VARCHAR(255),
  "question" TEXT NOT NULL,
  "consent" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "idx_safety_reports_type" ON "safety-reports"("type");
CREATE INDEX "idx_safety_reports_status" ON "safety-reports"("status");
CREATE INDEX "idx_safety_reports_created_at" ON "safety-reports"("created_at");
CREATE INDEX "idx_safety_reports_logs_report" ON "safety-reports-logs"("safety_report_id");
CREATE INDEX "idx_safety_reports_logs_actor" ON "safety-reports-logs"("actor_id");
CREATE INDEX "idx_safety_reports_logs_created_at" ON "safety-reports-logs"("created_at");
CREATE INDEX "idx_safety_reports_medical_status" ON "safety-reports-medical"("status");
CREATE INDEX "idx_safety_reports_medical_created_at" ON "safety-reports-medical"("created_at");
