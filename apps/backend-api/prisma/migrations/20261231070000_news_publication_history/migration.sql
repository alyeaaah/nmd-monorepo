BEGIN;

CREATE TYPE public.news_publication_event_kind AS ENUM (
  'SUBMITTED', 'RETURNED', 'APPROVED', 'CORRECTION', 'WITHDRAWN', 'RELEASED', 'REPUBLISHED'
);
CREATE TYPE public.news_publication_actor_kind AS ENUM ('HUMAN_REVIEWER', 'STAFF_ACCOUNT', 'UNKNOWN');
CREATE TABLE public.news_publication_events (
  id bigserial PRIMARY KEY,
  news_id bigint NOT NULL,
  version integer NOT NULL,
  kind public.news_publication_event_kind NOT NULL,
  actor_kind public.news_publication_actor_kind NOT NULL,
  actor_id uuid,
  feedback text,
  occurred_at timestamptz(6) NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT fk_news_publication_event_revision FOREIGN KEY (news_id, version)
    REFERENCES public.news_revisions(news_id, version) ON DELETE RESTRICT,
  CONSTRAINT uq_news_publication_event_action UNIQUE (news_id, version, kind),
  CONSTRAINT chk_news_publication_event_feedback CHECK (
    (kind = 'RETURNED' AND feedback IS NOT NULL AND length(btrim(feedback)) BETWEEN 1 AND 2000)
    OR (kind <> 'RETURNED' AND feedback IS NULL)
  ),
  CONSTRAINT chk_news_publication_event_actor CHECK (
    (actor_kind = 'UNKNOWN' AND actor_id IS NULL)
    OR (actor_kind <> 'UNKNOWN' AND actor_id IS NOT NULL)
  ),
  CONSTRAINT chk_news_publication_event_review_actor CHECK (
    kind NOT IN ('APPROVED', 'RETURNED') OR actor_kind IN ('HUMAN_REVIEWER', 'UNKNOWN')
  )
);
CREATE INDEX idx_news_publication_event_history
  ON public.news_publication_events (news_id, occurred_at DESC, id DESC);

-- Only reconstruct decisions that actually have a known timestamp and actor.
-- Prior submission/correction/withdrawal/release dates cannot be inferred reliably.
INSERT INTO public.news_publication_events
  (news_id, version, kind, actor_kind, actor_id, feedback, occurred_at)
SELECT news_id, version, outcome::text::public.news_publication_event_kind,
  'HUMAN_REVIEWER', actor_id, reason, decided_at
FROM public.news_review_decisions
ORDER BY decided_at, news_id, version;

-- Audit history is append-only even if a caller accidentally acquires UPDATE/DELETE.
CREATE FUNCTION public.reject_news_publication_event_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  RAISE EXCEPTION 'Publication history is immutable' USING ERRCODE = '55000';
END;
$$;
CREATE TRIGGER news_publication_events_immutable
  BEFORE UPDATE OR DELETE ON public.news_publication_events
  FOR EACH ROW EXECUTE FUNCTION public.reject_news_publication_event_change();
CREATE TRIGGER news_publication_events_no_truncate
  BEFORE TRUNCATE ON public.news_publication_events
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_news_publication_event_change();

ALTER TABLE public.news_publication_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_publication_events FROM PUBLIC;
REVOKE ALL ON SEQUENCE public.news_publication_events_id_seq FROM PUBLIC;
DO $$
DECLARE
  runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role', true), ''),
    CASE WHEN EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_role') THEN 'app_role' ELSE current_user::text END);
  api_role text;
BEGIN
  IF runtime_role IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'Publication history runtime must be a private API role';
  END IF;
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', runtime_role] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON public.news_publication_events FROM %I', api_role);
      EXECUTE format('REVOKE ALL ON SEQUENCE public.news_publication_events_id_seq FROM %I', api_role);
    END IF;
  END LOOP;
  EXECUTE format('GRANT SELECT, INSERT ON public.news_publication_events TO %I', runtime_role);
  EXECUTE format('GRANT USAGE ON SEQUENCE public.news_publication_events_id_seq TO %I', runtime_role);
  EXECUTE format('CREATE POLICY api_runtime_read ON public.news_publication_events FOR SELECT TO %I USING (true)', runtime_role);
  EXECUTE format('CREATE POLICY api_runtime_insert ON public.news_publication_events FOR INSERT TO %I WITH CHECK (true)', runtime_role);
END
$$;
COMMIT;
