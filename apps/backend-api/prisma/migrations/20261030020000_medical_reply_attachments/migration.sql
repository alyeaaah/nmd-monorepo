-- Private files attached by HCPs to replies on medical information requests.
CREATE TABLE "safety-reports-medical-conversation-attachments" (
    "id" BIGSERIAL NOT NULL,
    "conversation_id" BIGINT NOT NULL,
    "storage_public_id" VARCHAR(255) NOT NULL,
    "resource_type" VARCHAR(10) NOT NULL,
    "format" VARCHAR(10) NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "safety-reports-medical-conversation-attachments_pkey" PRIMARY KEY ("id")
);

-- One stored file can belong to one reply only (blocks token replay).
CREATE UNIQUE INDEX "uq_safety_medical_conversation_attachments_public_id" ON "safety-reports-medical-conversation-attachments"("storage_public_id");

CREATE INDEX "idx_safety_medical_conversation_attachments_conversation" ON "safety-reports-medical-conversation-attachments"("conversation_id");

ALTER TABLE "safety-reports-medical-conversation-attachments"
  ADD CONSTRAINT "fk_safety_medical_conversation_attachments_conversation"
  FOREIGN KEY ("conversation_id") REFERENCES "safety-reports-medical-conversation"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
