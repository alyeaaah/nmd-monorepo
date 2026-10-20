DO $$
BEGIN
  IF to_regclass('public.user_profiles') IS NULL THEN
    ALTER TABLE "staff_profiles" RENAME TO "user_profiles";
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'user_profiles'::regclass AND conname = 'PK_staff_profiles_id') THEN
    ALTER TABLE "user_profiles" RENAME CONSTRAINT "PK_staff_profiles_id" TO "user_profiles_pkey";
  ELSIF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'user_profiles'::regclass AND conname = 'staff_profiles_pkey') THEN
    ALTER TABLE "user_profiles" RENAME CONSTRAINT "staff_profiles_pkey" TO "user_profiles_pkey";
  END IF;

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'user_profiles'::regclass AND conname = 'FK_staff_profiles_user_id') THEN
    ALTER TABLE "user_profiles" RENAME CONSTRAINT "FK_staff_profiles_user_id" TO "FK_user_profiles_user_id";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'user_profiles'::regclass AND conname = 'CHK_staff_profiles_onboarding_state') THEN
    ALTER TABLE "user_profiles" RENAME CONSTRAINT "CHK_staff_profiles_onboarding_state" TO "CHK_user_profiles_onboarding_state";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'user_profiles'::regclass AND conname = 'UQ_staff_profiles_user_id') THEN
    ALTER TABLE "user_profiles" RENAME CONSTRAINT "UQ_staff_profiles_user_id" TO "UQ_user_profiles_user_id";
  END IF;
END $$;

ALTER INDEX IF EXISTS "IDX_staff_profiles_user_id" RENAME TO "IDX_user_profiles_user_id";
ALTER INDEX IF EXISTS "IDX_staff_profiles_onboarding_state" RENAME TO "IDX_user_profiles_onboarding_state";
ALTER INDEX IF EXISTS "IDX_staff_profiles_invitation_token_hash" RENAME TO "IDX_user_profiles_invitation_token_hash";

ALTER TABLE "user_profiles"
  ALTER COLUMN "is_enabled" DROP NOT NULL,
  ALTER COLUMN "is_enabled" DROP DEFAULT,
  ALTER COLUMN "onboarding_state" DROP NOT NULL,
  ALTER COLUMN "onboarding_state" DROP DEFAULT,
  ADD COLUMN IF NOT EXISTS "has_staff_profile" BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS "staff_profile_id" UUID,
  ADD COLUMN IF NOT EXISTS "has_hcp_profile" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS "hcp_profile_id" UUID,
  ADD COLUMN IF NOT EXISTS "professional_title" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "specialists" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "license_number" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "hcp_phone" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "institution" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "country" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "full_address" TEXT,
  ADD COLUMN IF NOT EXISTS "verification_status" VARCHAR(24),
  ADD COLUMN IF NOT EXISTS "submitted_at" TIMESTAMP(6),
  ADD COLUMN IF NOT EXISTS "verified_at" TIMESTAMP(6),
  ADD COLUMN IF NOT EXISTS "rejected_at" TIMESTAMP(6),
  ADD COLUMN IF NOT EXISTS "rejection_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "consented_to_verify" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "accepted_privacy_notice" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "hcp_created_at" TIMESTAMP(6),
  ADD COLUMN IF NOT EXISTS "hcp_updated_at" TIMESTAMP(6);

UPDATE "user_profiles"
SET "staff_profile_id" = "id";

ALTER TABLE "user_profiles"
  ALTER COLUMN "has_staff_profile" SET DEFAULT FALSE;

UPDATE "user_profiles" AS up
SET
  "has_hcp_profile" = TRUE,
  "hcp_profile_id" = hp."id",
  "professional_title" = hp."professional_title",
  "specialists" = hp."specialists",
  "license_number" = hp."license_number",
  "hcp_phone" = hp."phone",
  "institution" = hp."institution",
  "country" = hp."country",
  "full_address" = hp."full_address",
  "verification_status" = hp."verification_status",
  "submitted_at" = hp."submitted_at",
  "verified_at" = hp."verified_at",
  "rejected_at" = hp."rejected_at",
  "rejection_reason" = hp."rejection_reason",
  "consented_to_verify" = hp."consented_to_verify",
  "accepted_privacy_notice" = hp."accepted_privacy_notice",
  "hcp_created_at" = hp."created_at",
  "hcp_updated_at" = hp."updated_at"
FROM "hcp_profiles" AS hp
WHERE hp."user_id" = up."user_id";

INSERT INTO "user_profiles" (
  "id", "user_id", "has_staff_profile", "has_hcp_profile", "hcp_profile_id",
  "professional_title", "specialists", "license_number", "hcp_phone",
  "institution", "country", "full_address", "verification_status",
  "submitted_at", "verified_at", "rejected_at", "rejection_reason",
  "consented_to_verify", "accepted_privacy_notice", "created_at", "updated_at",
  "hcp_created_at", "hcp_updated_at"
)
SELECT
  hp."id", hp."user_id", FALSE, TRUE, hp."id",
  hp."professional_title", hp."specialists", hp."license_number", hp."phone",
  hp."institution", hp."country", hp."full_address", hp."verification_status",
  hp."submitted_at", hp."verified_at", hp."rejected_at", hp."rejection_reason",
  hp."consented_to_verify", hp."accepted_privacy_notice", hp."created_at", hp."updated_at",
  hp."created_at", hp."updated_at"
FROM "hcp_profiles" AS hp
WHERE NOT EXISTS (
  SELECT 1 FROM "user_profiles" AS up WHERE up."user_id" = hp."user_id"
);

CREATE UNIQUE INDEX IF NOT EXISTS "UQ_user_profiles_staff_profile_id"
  ON "user_profiles"("staff_profile_id");
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_user_profiles_hcp_profile_id"
  ON "user_profiles"("hcp_profile_id");
CREATE INDEX IF NOT EXISTS "IDX_user_profiles_verification_status"
  ON "user_profiles"("verification_status");

DROP TABLE "hcp_profiles";
