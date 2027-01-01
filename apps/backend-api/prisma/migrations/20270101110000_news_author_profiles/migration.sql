BEGIN;

-- Public author identities are editorial records, never staff accounts.
-- Existing free-text bylines remain untouched; association is explicit per revision.
CREATE TABLE public.news_author_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug varchar(100) NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND slug !~ '^[0-9]+$'),
  display_name varchar(120) NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 120),
  bio varchar(2000),
  photo_url text,
  is_public boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at timestamptz(6) NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz(6) NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX idx_news_author_profiles_display_name ON public.news_author_profiles(display_name, id);
ALTER TABLE public.news_revisions ADD COLUMN author_profile_id uuid;
ALTER TABLE public.news_revisions ADD CONSTRAINT fk_news_revision_author_profile
  FOREIGN KEY (author_profile_id) REFERENCES public.news_author_profiles(id) ON DELETE RESTRICT ON UPDATE NO ACTION;
CREATE INDEX idx_news_revision_author_profile ON public.news_revisions(author_profile_id);
ALTER TABLE public.news_author_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_author_profiles FROM PUBLIC;
DO $$
DECLARE runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role', true), ''), 'app_role');
  api_role text;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=runtime_role AND rolcanlogin AND NOT rolsuper AND NOT rolbypassrls)
    OR runtime_role IN ('anon','authenticated',current_user::text) THEN
    RAISE EXCEPTION 'Author profile requires distinct private runtime role';
  END IF;
  FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
      EXECUTE format('REVOKE ALL ON public.news_author_profiles FROM %I',api_role);
    END IF;
  END LOOP;
  EXECUTE format('GRANT SELECT, INSERT (slug,display_name,bio,photo_url,is_public), UPDATE (display_name,bio,photo_url,is_public,version,updated_at) ON public.news_author_profiles TO %I',runtime_role);
  EXECUTE format('CREATE POLICY api_runtime_all ON public.news_author_profiles FOR ALL TO %I USING (true) WITH CHECK (true)',runtime_role);
END $$;
COMMIT;
