BEGIN;
CREATE TYPE public.publication_attempt_operation AS ENUM ('APPROVE','LEGACY_PUBLISH','LEGACY_CREATE','LEGACY_UPDATE');
CREATE TYPE public.publication_attempt_outcome AS ENUM ('SUCCESS','VALIDATION','DENIED','CONFLICT','SERVICE');
CREATE TYPE public.publication_cache_outcome AS ENUM ('REVALIDATED','FAILED','NOT_CONFIGURED');
-- Only server-generated correlation ID, outcome and timestamps. No article,
-- account, origin/IP, URL, raw body or error data. No invented historical events.
CREATE TABLE public.publication_attempts (
  id uuid PRIMARY KEY,
  operation public.publication_attempt_operation NOT NULL,
  outcome public.publication_attempt_outcome,
  http_status integer CHECK (http_status BETWEEN 100 AND 599),
  cache_outcome public.publication_cache_outcome,
  started_at timestamptz(6) NOT NULL DEFAULT now(),
  completed_at timestamptz(6),
  CHECK ((outcome IS NULL) = (completed_at IS NULL)),
  CHECK (http_status IS NOT NULL OR outcome IS NULL OR outcome='SERVICE'),
  CHECK (cache_outcome IS NULL OR (operation='APPROVE' AND outcome IS NOT NULL AND outcome='SUCCESS'))
);
CREATE INDEX idx_publication_attempt_completed ON public.publication_attempts(completed_at,outcome);
CREATE INDEX idx_publication_attempt_started ON public.publication_attempts(started_at);
-- Feedback metrics scan attempt-time windows, not message or recipient data.
CREATE INDEX idx_contact_delivery_attempt_started ON public.contact_delivery_attempts(started_at);
ALTER TABLE public.publication_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.publication_attempts FROM PUBLIC;
DO $$
DECLARE
  runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role',true),''),CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname='app_role') THEN 'app_role' ELSE current_user::text END);
  api_role text;
BEGIN
  IF runtime_role IN ('anon','authenticated') THEN RAISE EXCEPTION 'Publication metrics require a private API role'; END IF;
  FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
      EXECUTE format('REVOKE ALL ON public.publication_attempts FROM %I',api_role);
    END IF;
  END LOOP;
  EXECUTE format('REVOKE UPDATE,DELETE,TRUNCATE ON public.publication_attempts FROM %I',runtime_role);
  EXECUTE format('GRANT SELECT,INSERT ON public.publication_attempts TO %I',runtime_role);
  EXECUTE format('GRANT UPDATE (outcome,http_status,cache_outcome,completed_at) ON public.publication_attempts TO %I',runtime_role);
  EXECUTE format('CREATE POLICY publication_attempt_read ON public.publication_attempts FOR SELECT TO %I USING (true)',runtime_role);
  EXECUTE format('CREATE POLICY publication_attempt_insert ON public.publication_attempts FOR INSERT TO %I WITH CHECK (true)',runtime_role);
  EXECUTE format('CREATE POLICY publication_attempt_update ON public.publication_attempts FOR UPDATE TO %I USING (true) WITH CHECK (true)',runtime_role);
END $$;
COMMIT;
