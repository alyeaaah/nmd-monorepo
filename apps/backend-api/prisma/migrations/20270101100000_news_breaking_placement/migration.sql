BEGIN;

-- One persistent row gives a monotonic version across clear and replacement.
-- The empty placement is represented by all four optional fields being NULL.
CREATE TABLE public.news_breaking_placement (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  news_id bigint REFERENCES public.news(id) ON DELETE RESTRICT ON UPDATE NO ACTION,
  label varchar(80),
  starts_at timestamptz(6),
  expires_at timestamptz(6),
  updated_at timestamptz(6) NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT ck_news_breaking_placement_fields CHECK (
    (news_id IS NULL AND label IS NULL AND starts_at IS NULL AND expires_at IS NULL)
    OR
    (news_id IS NOT NULL AND label IS NOT NULL AND length(btrim(label)) BETWEEN 1 AND 80
      AND starts_at IS NOT NULL AND expires_at IS NOT NULL AND starts_at < expires_at)
  )
);
INSERT INTO public.news_breaking_placement(id) VALUES (1);
ALTER TABLE public.news_breaking_placement ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_breaking_placement FROM PUBLIC;
DO $$
DECLARE
  runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role', true), ''), 'app_role');
  api_role text;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=runtime_role AND rolcanlogin AND NOT rolsuper AND NOT rolbypassrls)
    OR runtime_role IN ('anon','authenticated',current_user::text) THEN
    RAISE EXCEPTION 'Breaking placement requires distinct private runtime role';
  END IF;
  FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
      EXECUTE format('REVOKE ALL ON public.news_breaking_placement FROM %I',api_role);
    END IF;
  END LOOP;
  EXECUTE format('GRANT SELECT, UPDATE (version,news_id,label,starts_at,expires_at,updated_at) ON public.news_breaking_placement TO %I', runtime_role);
  EXECUTE format('CREATE POLICY api_runtime_all ON public.news_breaking_placement FOR ALL TO %I USING (true) WITH CHECK (true)', runtime_role);
END $$;
COMMIT;
