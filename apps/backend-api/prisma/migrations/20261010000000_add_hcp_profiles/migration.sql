CREATE TABLE IF NOT EXISTS "hcp_profiles" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "professional_title" VARCHAR(64) NOT NULL,
  "specialists" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "license_number" VARCHAR(120) NOT NULL,
  "phone" VARCHAR(64),
  "institution" VARCHAR(255) NOT NULL,
  "country" VARCHAR(120) NOT NULL,
  "full_address" TEXT,
  "verification_status" VARCHAR(24) NOT NULL DEFAULT 'pending',
  "submitted_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "verified_at" TIMESTAMP(6),
  "rejected_at" TIMESTAMP(6),
  "rejection_reason" TEXT,
  "consented_to_verify" BOOLEAN NOT NULL DEFAULT FALSE,
  "accepted_privacy_notice" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FK_hcp_profiles_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "UQ_hcp_profiles_user_id" ON "hcp_profiles"("user_id");
CREATE INDEX IF NOT EXISTS "IDX_hcp_profiles_verification_status" ON "hcp_profiles"("verification_status");
