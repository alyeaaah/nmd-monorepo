-- One profile row has one canonical id and one shared phone number.
ALTER TABLE "user_profiles"
  ALTER COLUMN "phone" TYPE VARCHAR(64);

UPDATE "user_profiles"
SET "phone" = COALESCE("phone", "hcp_phone")
WHERE "phone" IS NULL AND "hcp_phone" IS NOT NULL;

ALTER TABLE "user_profiles"
  DROP COLUMN "hcp_phone",
  DROP COLUMN "hcp_profile_id",
  DROP COLUMN "staff_profile_id";
