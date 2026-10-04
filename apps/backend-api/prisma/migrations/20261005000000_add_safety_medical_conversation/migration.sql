CREATE TABLE "safety-reports-medical-conversation" (
  "id" BIGSERIAL PRIMARY KEY,
  "medical_report_id" BIGINT NOT NULL,
  "sender_type" VARCHAR(32) NOT NULL,
  "sender_name" VARCHAR(255) NOT NULL,
  "sender_email" VARCHAR(255),
  "message" TEXT NOT NULL,
  "attachment_urls" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "actor_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fk_safety_reports_medical_conversation_report"
    FOREIGN KEY ("medical_report_id")
    REFERENCES "safety-reports-medical"("id")
    ON DELETE CASCADE,
  CONSTRAINT "fk_safety_reports_medical_conversation_actor"
    FOREIGN KEY ("actor_id")
    REFERENCES "users"("id")
    ON DELETE SET NULL
);

CREATE INDEX "idx_safety_reports_medical_conversation_report"
  ON "safety-reports-medical-conversation"("medical_report_id");
CREATE INDEX "idx_safety_reports_medical_conversation_actor"
  ON "safety-reports-medical-conversation"("actor_id");
CREATE INDEX "idx_safety_reports_medical_conversation_created_at"
  ON "safety-reports-medical-conversation"("created_at");
