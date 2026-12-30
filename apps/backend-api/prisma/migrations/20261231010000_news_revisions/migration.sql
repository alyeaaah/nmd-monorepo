BEGIN;

CREATE TYPE public.news_revision_status AS ENUM ('DRAFT', 'SUBMITTED', 'RETURNED', 'APPROVED');

CREATE TABLE public.news_revisions (
  news_id bigint NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  status public.news_revision_status NOT NULL DEFAULT 'DRAFT',
  baseline_import boolean NOT NULL DEFAULT false,
  author_user_id uuid,
  category_id bigint,
  title varchar(255) NOT NULL,
  author varchar(120),
  thumbnail_url text,
  thumbnail_public_id varchar(255),
  content text,
  meta_description varchar(300),
  gallery jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(gallery) = 'array'),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT pk_news_revisions PRIMARY KEY (news_id, version),
  CONSTRAINT fk_news_revision_story FOREIGN KEY (news_id) REFERENCES public.news(id) ON DELETE RESTRICT,
  CONSTRAINT fk_news_revision_author FOREIGN KEY (author_user_id) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT fk_news_revision_category FOREIGN KEY (category_id) REFERENCES public.news_categories(id) ON DELETE SET NULL
);

ALTER TABLE public.news ADD COLUMN live_revision_version integer;
ALTER TABLE public.news ADD CONSTRAINT uq_news_live_revision UNIQUE (id, live_revision_version);
ALTER TABLE public.news ADD CONSTRAINT fk_news_live_revision
  FOREIGN KEY (id, live_revision_version) REFERENCES public.news_revisions(news_id, version);

ALTER TABLE public.news_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_revisions FROM PUBLIC;

DO $$
DECLARE
  runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role', true), ''),
    CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_role') THEN 'app_role' ELSE current_user::text END);
  api_role text;
BEGIN
  IF runtime_role IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'News revision runtime must be a private API role';
  END IF;
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON public.news_revisions FROM %I', api_role);
    END IF;
  END LOOP;
  EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.news_revisions TO %I', runtime_role);
  EXECUTE format(
    'CREATE POLICY api_runtime_all ON public.news_revisions FOR ALL TO %I USING (true) WITH CHECK (true)',
    runtime_role
  );
END
$$;

-- BEGIN NEWS REVISION BACKFILL
WITH imported AS (
  INSERT INTO public.news_revisions (
    news_id, version, status, baseline_import, category_id, title, author,
    thumbnail_url, thumbnail_public_id, content, meta_description, created_at, updated_at
  )
  SELECT id, 1, CASE WHEN publication_status = 'PUBLISHED' AND deleted_at IS NULL
    THEN 'APPROVED'::public.news_revision_status ELSE 'DRAFT'::public.news_revision_status END,
    true, category_id, title, author, thumbnail_url, thumbnail_public_id, content,
    meta_description, created_at, updated_at
  FROM public.news n
  WHERE NOT EXISTS (SELECT 1 FROM public.news_revisions r WHERE r.news_id = n.id)
  ON CONFLICT (news_id, version) DO NOTHING
  RETURNING news_id, version, status
)
UPDATE public.news n
SET live_revision_version = imported.version
FROM imported
WHERE n.id = imported.news_id AND imported.status = 'APPROVED'
  AND n.live_revision_version IS NULL;
-- END NEWS REVISION BACKFILL

COMMIT;
