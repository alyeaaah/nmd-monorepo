BEGIN;

ALTER TABLE public.news_categories ADD COLUMN slug varchar(80);

-- BEGIN CATEGORY SLUG BACKFILL
-- Include inactive and deleted categories in ascending ID order; existing
-- slugs remain reserved on rerun, and no article/category IDs are rewritten.
DO $$
DECLARE
  category record;
  base_slug text;
  candidate text;
  suffix bigint;
BEGIN
  FOR category IN SELECT id, name FROM public.news_categories WHERE slug IS NULL ORDER BY id LOOP
    base_slug := trim(both '-' from regexp_replace(
      lower(regexp_replace(normalize(category.name, NFKD), U&'[\0300-\036f]', '', 'g') COLLATE "C"),
      '[^a-z0-9]+', '-', 'g'));
    base_slug := coalesce(nullif(rtrim(left(base_slug, 60), '-'), ''), 'section');
    candidate := base_slug;
    suffix := 2;
    WHILE EXISTS (SELECT 1 FROM public.news_categories WHERE slug = candidate) LOOP
      candidate := base_slug || '-' || suffix;
      suffix := suffix + 1;
    END LOOP;
    UPDATE public.news_categories SET slug = candidate WHERE id = category.id;
  END LOOP;
END
$$;
-- END CATEGORY SLUG BACKFILL

ALTER TABLE public.news_categories ALTER COLUMN slug SET NOT NULL;
ALTER TABLE public.news_categories ADD CONSTRAINT news_categories_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
CREATE UNIQUE INDEX news_categories_slug_key ON public.news_categories(slug);

COMMIT;
