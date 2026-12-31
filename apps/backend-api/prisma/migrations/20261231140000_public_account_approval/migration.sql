BEGIN;
CREATE TYPE public."PublicAccountReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
-- No legacy inference or backfill: staff and historical identities are not public applicants.
ALTER TABLE public.users ADD COLUMN public_account_status public."PublicAccountReviewStatus";
CREATE INDEX "IDX_users_public_review" ON public.users (public_account_status, created_at, id);
CREATE TABLE public.public_account_decisions (
  user_id uuid PRIMARY KEY,
  actor_id uuid NOT NULL,
  status public."PublicAccountReviewStatus" NOT NULL CHECK (status IN ('APPROVED', 'REJECTED')),
  decided_at timestamp(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (user_id <> actor_id)
);
-- Fresh authorization contexts observe decisions without invalidating independent staff sessions.
DROP TRIGGER "trg_users_authz_epoch" ON public.users;
CREATE TRIGGER "trg_users_authz_epoch"
  AFTER UPDATE OF "token_version", "public_account_status", "emailVerifiedAt" OR DELETE ON public.users
  FOR EACH STATEMENT EXECUTE FUNCTION "bump_authz_epoch"();
ALTER TABLE public.public_account_decisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.public_account_decisions FROM PUBLIC;
DO $$
DECLARE
  runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role', true), ''),
    CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_role') THEN 'app_role' ELSE current_user::text END);
  api_role text;
BEGIN
  IF runtime_role IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'Public account decisions require a private API role';
  END IF;
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON public.public_account_decisions FROM %I', api_role);
    END IF;
  END LOOP;
  EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON public.public_account_decisions FROM %I', runtime_role);
  EXECUTE format('GRANT SELECT, INSERT ON public.public_account_decisions TO %I', runtime_role);
  EXECUTE format('CREATE POLICY public_account_decisions_read ON public.public_account_decisions FOR SELECT TO %I USING (true)', runtime_role);
  EXECUTE format('CREATE POLICY public_account_decisions_insert ON public.public_account_decisions FOR INSERT TO %I WITH CHECK (true)', runtime_role);
END $$;
COMMIT;
