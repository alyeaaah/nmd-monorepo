-- Session revocation: every session JWT carries `ver`; the API rejects tokens
-- whose `ver` no longer matches. Bumped on password reset and staff removal.
ALTER TABLE "users" ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 0;
