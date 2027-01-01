BEGIN;

ALTER TABLE public.news_revisions ADD COLUMN thumbnail_alt_text varchar(300);
CREATE TYPE public.news_review_outcome AS ENUM ('RETURNED', 'APPROVED');

-- Actor ID is an immutable snapshot. Removing an account preserves the audit trail.
CREATE TABLE public.news_review_decisions (
  news_id bigint NOT NULL,
  version integer NOT NULL,
  outcome public.news_review_outcome NOT NULL,
  actor_id uuid NOT NULL,
  reason text,
  decided_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT pk_news_review_decisions PRIMARY KEY (news_id, version),
  CONSTRAINT fk_news_review_revision FOREIGN KEY (news_id, version)
    REFERENCES public.news_revisions(news_id, version) ON DELETE RESTRICT,
  CONSTRAINT chk_news_review_reason CHECK (
    (outcome = 'APPROVED' AND reason IS NULL) OR
    (outcome = 'RETURNED' AND reason IS NOT NULL AND length(btrim(reason)) BETWEEN 1 AND 2000)
  )
);

ALTER TABLE public.news_review_decisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_review_decisions FROM PUBLIC;

DO $$
DECLARE
  runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role', true), ''),
    CASE WHEN EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_role') THEN 'app_role' ELSE current_user::text END);
  api_role text;
BEGIN
  IF runtime_role IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'Review runtime must be a private API role';
  END IF;
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', runtime_role] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON public.news_review_decisions FROM %I', api_role);
    END IF;
  END LOOP;
  EXECUTE format('GRANT SELECT, INSERT ON public.news_review_decisions TO %I', runtime_role);
  EXECUTE format('CREATE POLICY api_runtime_read ON public.news_review_decisions FOR SELECT TO %I USING (true)', runtime_role);
  EXECUTE format('CREATE POLICY api_runtime_insert ON public.news_review_decisions FOR INSERT TO %I WITH CHECK (true)', runtime_role);
END
$$;

COMMIT;
