BEGIN;

CREATE TABLE public.homepage_lead (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  news_id bigint NOT NULL UNIQUE,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT fk_homepage_lead_news
    FOREIGN KEY (news_id) REFERENCES public.news(id) ON DELETE CASCADE ON UPDATE NO ACTION
);

ALTER TABLE public.homepage_lead ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.homepage_lead FROM PUBLIC;

DO $$
DECLARE
  runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role', true), ''),
    CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_role') THEN 'app_role' ELSE current_user::text END);
  api_role text;
BEGIN
  IF runtime_role IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'Homepage lead storage requires a private API role';
  END IF;
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON public.homepage_lead FROM %I', api_role);
    END IF;
  END LOOP;
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.homepage_lead TO %I', runtime_role);
  EXECUTE format(
    'CREATE POLICY api_runtime_all ON public.homepage_lead FOR ALL TO %I USING (true) WITH CHECK (true)',
    runtime_role
  );
END
$$;

COMMIT;
