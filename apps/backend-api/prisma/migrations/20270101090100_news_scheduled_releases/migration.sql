BEGIN;
CREATE TYPE public.news_scheduled_release_state AS ENUM ('PENDING','CANCELLED','FAILED','COMPLETED');
CREATE TABLE public.news_scheduled_releases (
  id uuid PRIMARY KEY,
  news_id bigint NOT NULL,
  version integer NOT NULL,
  approved_actor_id uuid NOT NULL,
  approved_at timestamptz(6) NOT NULL,
  approved_token_version integer NOT NULL,
  scheduled_for timestamptz(6) NOT NULL,
  source_time_zone varchar(100) NOT NULL,
  state public.news_scheduled_release_state NOT NULL DEFAULT 'PENDING',
  attempts integer NOT NULL DEFAULT 0,
  last_attempt_at timestamptz(6),
  finished_at timestamptz(6),
  result_code varchar(64),
  cancelled_by uuid,
  CONSTRAINT fk_news_scheduled_release_decision FOREIGN KEY(news_id,version)
    REFERENCES public.news_review_decisions(news_id,version) ON DELETE RESTRICT,
  CONSTRAINT uq_news_scheduled_release_decision UNIQUE(news_id,version),
  CONSTRAINT chk_news_scheduled_release_time CHECK(scheduled_for > approved_at),
  CONSTRAINT chk_news_scheduled_release_attempts CHECK(attempts BETWEEN 0 AND 3),
  CONSTRAINT chk_news_scheduled_release_finished CHECK(
    (state='PENDING' AND finished_at IS NULL) OR
    (state<>'PENDING' AND finished_at IS NOT NULL AND result_code IS NOT NULL)),
  CONSTRAINT chk_news_scheduled_release_completed CHECK(
    state<>'COMPLETED' OR (finished_at>=scheduled_for AND result_code='released'))
);
CREATE UNIQUE INDEX uq_news_scheduled_release_pending_story
  ON public.news_scheduled_releases(news_id) WHERE state='PENDING';
CREATE INDEX idx_news_scheduled_release_due
  ON public.news_scheduled_releases(scheduled_for,id) WHERE state='PENDING';
ALTER TABLE public.news_publication_events DROP CONSTRAINT chk_news_publication_event_actor;
ALTER TABLE public.news_publication_events ADD CONSTRAINT chk_news_publication_event_actor CHECK(
   (actor_kind='UNKNOWN' AND actor_id IS NULL)
   OR (actor_kind='SCHEDULER' AND actor_id IS NULL AND kind IN ('RELEASED','REPUBLISHED'))
   OR (actor_kind IN ('HUMAN_REVIEWER','STAFF_ACCOUNT') AND actor_id IS NOT NULL)
);
ALTER TABLE public.news_scheduled_releases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_scheduled_releases FROM PUBLIC;
DO $$
DECLARE runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role',true),''),'app_role');
  api_role text;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=runtime_role AND rolcanlogin AND NOT rolsuper AND NOT rolbypassrls)
    OR runtime_role IN ('anon','authenticated',current_user::text) THEN
    RAISE EXCEPTION 'Distinct non-bypass runtime role required';
  END IF;
  EXECUTE format('CREATE POLICY api_runtime_all ON public.news_scheduled_releases FOR ALL TO %I USING (true) WITH CHECK (true)',runtime_role);
  EXECUTE format('REVOKE ALL ON public.news_scheduled_releases FROM %I',runtime_role);
  EXECUTE format('GRANT SELECT,INSERT ON public.news_scheduled_releases TO %I',runtime_role);
  EXECUTE format('GRANT UPDATE(state,attempts,last_attempt_at,finished_at,result_code,cancelled_by) ON public.news_scheduled_releases TO %I',runtime_role);
  FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
      EXECUTE format('REVOKE ALL ON public.news_scheduled_releases FROM %I',api_role);
    END IF;
  END LOOP;
END $$;
COMMIT;
