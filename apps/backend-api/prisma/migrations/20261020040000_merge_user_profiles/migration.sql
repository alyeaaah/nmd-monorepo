-- Fresh bootstrap has no legacy NMD profiles to copy.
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
  ADD COLUMN IF NOT EXISTS "has_nmd_profile" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS "nmd_profile_id" UUID,
  ADD COLUMN IF NOT EXISTS "professional_title" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "specialists" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "license_number" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "nmd_phone" VARCHAR(64),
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
  ADD COLUMN IF NOT EXISTS "nmd_created_at" TIMESTAMP(6),
  ADD COLUMN IF NOT EXISTS "nmd_updated_at" TIMESTAMP(6);

UPDATE "user_profiles"
SET "staff_profile_id" = "id";

ALTER TABLE "user_profiles"
  ALTER COLUMN "has_staff_profile" SET DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS "UQ_user_profiles_staff_profile_id"
  ON "user_profiles"("staff_profile_id");
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_user_profiles_nmd_profile_id"
  ON "user_profiles"("nmd_profile_id");
CREATE INDEX IF NOT EXISTS "IDX_user_profiles_verification_status"
  ON "user_profiles"("verification_status");
