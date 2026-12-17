-- One profile row has one canonical id and one shared phone number.
ALTER TABLE "user_profiles"
  ALTER COLUMN "phone" TYPE VARCHAR(64);

UPDATE "user_profiles"
SET "phone" = COALESCE("phone", "nmd_phone")
WHERE "phone" IS NULL AND "nmd_phone" IS NOT NULL;

ALTER TABLE "user_profiles"
  DROP COLUMN "nmd_phone",
  DROP COLUMN "nmd_profile_id",
  DROP COLUMN "staff_profile_id";
