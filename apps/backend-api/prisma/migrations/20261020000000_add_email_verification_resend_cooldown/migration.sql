ALTER TABLE "users"
ADD COLUMN "emailVerificationResendCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "emailVerificationResendAvailableAt" TIMESTAMP(6);
