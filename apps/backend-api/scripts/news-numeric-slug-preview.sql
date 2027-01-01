-- Read-only dry run. Inspect all rows and review all collisions before applying.
-- No migration or live-data write is performed by this query.
WITH proposed AS (
  SELECT id, slug AS old_slug, deleted_at IS NOT NULL AS deleted,
         'article-' || left(slug, 172) AS proposed_slug,
         COALESCE(NULLIF(ltrim(slug, '0'), ''), '0') AS numeric_alias
  FROM public.news WHERE slug ~ '^[0-9]+$'
)
SELECT p.id::text AS id, p.old_slug, p.deleted,
       CASE WHEN p.deleted THEN NULL ELSE p.proposed_slug END AS proposed_slug,
       owner.id::text AS numeric_id_owner,
       COALESCE(ARRAY(
         SELECT n.id::text FROM public.news n
         WHERE NOT p.deleted AND n.deleted_at IS NULL
           AND n.id <> p.id AND n.slug = p.proposed_slug
         UNION
         SELECT q.id::text FROM proposed q
         WHERE NOT p.deleted AND NOT q.deleted AND q.id <> p.id AND q.proposed_slug = p.proposed_slug
         ORDER BY 1
       ), ARRAY[]::text[]) AS collision_ids
FROM proposed p
LEFT JOIN public.news owner ON owner.id::text = p.numeric_alias
ORDER BY p.id;
