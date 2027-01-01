BEGIN;
-- Topics are editorial vocabulary, separate from sections. Assignments are
-- immutable per revision and retain the approved label on rename/deactivation.
CREATE TABLE public.news_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug varchar(80) NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND slug !~ '^[0-9]+$'),
  name varchar(120) NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  normalized_name varchar(240) NOT NULL UNIQUE CHECK (length(btrim(normalized_name)) >= 1),
  is_active boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at timestamptz(6) NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz(6) NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE public.news_revision_topics (
  news_id bigint NOT NULL,
  version integer NOT NULL,
  topic_id uuid NOT NULL,
  name varchar(120) NOT NULL,
  slug varchar(80) NOT NULL,
  CONSTRAINT pk_news_revision_topics PRIMARY KEY (news_id,version,topic_id),
  CONSTRAINT fk_news_revision_topic_revision FOREIGN KEY (news_id,version)
    REFERENCES public.news_revisions(news_id,version) ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT fk_news_revision_topic_topic FOREIGN KEY (topic_id)
    REFERENCES public.news_topics(id) ON DELETE RESTRICT ON UPDATE NO ACTION
);
CREATE INDEX idx_news_revision_topics_topic ON public.news_revision_topics(topic_id,news_id,version);
ALTER TABLE public.news_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.news_revision_topics ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_topics, public.news_revision_topics FROM PUBLIC;
DO $$
DECLARE runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role', true), ''), 'app_role');
  api_role text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=runtime_role AND rolcanlogin AND NOT rolsuper AND NOT rolbypassrls)
    OR runtime_role IN ('anon','authenticated',current_user::text) THEN
    RAISE EXCEPTION 'News topics require distinct private runtime role';
  END IF;
  FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
      EXECUTE format('REVOKE ALL ON public.news_topics,public.news_revision_topics FROM %I',api_role);
    END IF;
  END LOOP;
  EXECUTE format('GRANT SELECT, INSERT (slug,name,normalized_name,is_active), UPDATE (name,normalized_name,is_active,version,updated_at) ON public.news_topics TO %I',runtime_role);
  EXECUTE format('GRANT SELECT, INSERT ON public.news_revision_topics TO %I',runtime_role);
  EXECUTE format('CREATE POLICY api_runtime_all ON public.news_topics FOR ALL TO %I USING (true) WITH CHECK (true)',runtime_role);
  EXECUTE format('CREATE POLICY api_runtime_all ON public.news_revision_topics FOR ALL TO %I USING (true) WITH CHECK (true)',runtime_role);
END $$;
COMMIT;
