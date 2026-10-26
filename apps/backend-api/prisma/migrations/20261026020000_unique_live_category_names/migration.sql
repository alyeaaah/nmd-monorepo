-- QA #44: category names are unique (case-insensitive) among live rows.
-- The API checks this first with a friendly 409; these indexes close the race.
-- Existing duplicates are left alone (rename them in the CMS, then re-run
-- the CREATE INDEX statements) instead of failing the deploy.
DO $$
DECLARE
  t text;
  dup integer;
BEGIN
  FOREACH t IN ARRAY ARRAY['product_categories', 'news_categories', 'journal_categories'] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = t
    ) THEN
      dup := NULL;
      EXECUTE format(
        'SELECT 1 FROM %I WHERE deleted_at IS NULL GROUP BY lower(btrim(name)) HAVING count(*) > 1 LIMIT 1', t
      ) INTO dup;
      IF dup IS NOT NULL THEN
        RAISE NOTICE 'Skipping unique name index on %: duplicate live names exist', t;
      ELSE
        EXECUTE format(
          'CREATE UNIQUE INDEX IF NOT EXISTS %I ON %I (lower(btrim(name))) WHERE deleted_at IS NULL',
          'uq_' || t || '_live_name', t
        );
      END IF;
    END IF;
  END LOOP;
END
$$;
