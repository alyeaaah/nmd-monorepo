-- Numeric public paths are reserved for legacy news IDs. Review the inventory
-- (scripts/news-numeric-slug-preview.sql) before any populated deployment.
-- Fail closed on collisions instead of silently assigning an unreviewed slug.
BEGIN;
LOCK TABLE public.news IN SHARE ROW EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (
    WITH proposed AS (
      SELECT id, 'article-' || left(slug, 172) AS candidate
      FROM public.news WHERE deleted_at IS NULL AND slug ~ '^[0-9]+$'
    )
    SELECT 1 FROM proposed p JOIN public.news n
      ON n.deleted_at IS NULL AND n.id <> p.id AND n.slug = p.candidate
    UNION ALL
    SELECT 1 FROM proposed GROUP BY candidate HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Numeric news slug collision: review news-numeric-slug-preview.sql mapping before applying #45';
  END IF;
END
$$;

-- Only change story identity slug. Preserve IDs, timestamps, approved revisions,
-- review decisions, homepage lead references and historical deleted stories.
UPDATE public.news
SET slug = 'article-' || left(slug, 172)
WHERE deleted_at IS NULL AND slug ~ '^[0-9]+$';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'news_slug_not_numeric_live' AND conrelid = 'public.news'::regclass
  ) THEN
    ALTER TABLE public.news ADD CONSTRAINT news_slug_not_numeric_live
      CHECK (deleted_at IS NOT NULL OR slug IS NULL OR slug !~ '^[0-9]+$');
  END IF;
END
$$;
COMMIT;
