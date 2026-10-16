ALTER TABLE "users"
ADD COLUMN "emailVerificationTokenHash" VARCHAR(255),
ADD COLUMN "emailVerificationExpiresAt" TIMESTAMP(6);

-- Verification is required for new credential registrations. Existing accounts
-- are grandfathered in so this deployment does not lock out current users.
UPDATE "users"
SET "emailVerifiedAt" = CURRENT_TIMESTAMP
WHERE "authProvider" = 'credentials'
  AND "emailVerifiedAt" IS NULL;

CREATE INDEX "IDX_users_email_verification_token_hash"
ON "users"("emailVerificationTokenHash");
