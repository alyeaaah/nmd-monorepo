-- Reverts 20261025000000..20261025030000. Run in ONE transaction:
--   psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -1 -f 01_down.sql
-- Requires dx_rollback.* from 00_snapshot_before.sql.

-- 20261025030000_authz_epoch
DROP TRIGGER IF EXISTS "trg_user_roles_authz_epoch"       ON "user_roles";
DROP TRIGGER IF EXISTS "trg_roles_authz_epoch"            ON "roles";
DROP TRIGGER IF EXISTS "trg_role_permissions_authz_epoch" ON "role_permissions";
DROP TRIGGER IF EXISTS "trg_user_profiles_authz_epoch"    ON "user_profiles";
DROP TRIGGER IF EXISTS "trg_users_authz_epoch"            ON "users";
DROP FUNCTION IF EXISTS "bump_authz_epoch"();
DROP TABLE IF EXISTS "authz_state";

-- 20261025020000_public_read_indexes (pg_trgm left installed: harmless, may be shared)
DROP INDEX IF EXISTS "idx_news_title_trgm";
DROP INDEX IF EXISTS "idx_products_name_trgm";
DROP INDEX IF EXISTS "idx_news_admin_list";
DROP INDEX IF EXISTS "idx_products_admin_list";
DROP INDEX IF EXISTS "idx_news_public_feed";
DROP INDEX IF EXISTS "idx_news_public_feed_by_category";
DROP INDEX IF EXISTS "idx_products_public_feed";
DROP INDEX IF EXISTS "idx_products_public_feed_by_category";
DROP INDEX IF EXISTS "uq_news_slug_live";
UPDATE news n SET slug = s.slug
FROM dx_rollback.news_slugs s
WHERE s.id = n.id AND n.slug IS DISTINCT FROM s.slug;

-- 20261025010000_add_user_token_version
ALTER TABLE "users" DROP COLUMN IF EXISTS "token_version";

-- 20261025000000_lock_down_supabase_data_api
DO $$
DECLARE r record;
BEGIN
  -- policies created by the migration (not present before)
  FOR r IN SELECT tablename FROM pg_policies
           WHERE schemaname = 'public' AND policyname = 'api_runtime_all'
             AND (tablename, policyname) NOT IN (SELECT tablename, policyname FROM dx_rollback.policies)
  LOOP
    EXECUTE format('DROP POLICY api_runtime_all ON public.%I', r.tablename);
  END LOOP;
  -- RLS flags back to their previous values
  FOR r IN SELECT * FROM dx_rollback.table_rls WHERE NOT relrowsecurity LOOP
    EXECUTE format('ALTER TABLE public.%I DISABLE ROW LEVEL SECURITY', r.relname);
  END LOOP;
  -- exact previous grants to anon/authenticated
  FOR r IN SELECT * FROM dx_rollback.grants LOOP
    BEGIN
      EXECUTE format('GRANT %s ON %s public.%s TO %I', r.privilege_type, r.kind,
        CASE WHEN r.kind = 'FUNCTION' THEN r.obj ELSE quote_ident(r.obj) END, r.grantee);
    EXCEPTION WHEN undefined_table OR undefined_function OR undefined_object THEN
      RAISE NOTICE 'skip grant %', r;
    END;
  END LOOP;
END $$;
-- Default privileges: compare `SELECT * FROM dx_rollback.default_acl` with
-- pg_default_acl and re-issue ALTER DEFAULT PRIVILEGES ... GRANT by hand if they
-- differ (Supabase default: GRANT ALL ON TABLES/SEQUENCES/FUNCTIONS TO anon, authenticated).

-- Make Prisma forget the migrations so they can be re-applied later.
DELETE FROM "_prisma_migrations" WHERE migration_name IN (
  '20261025000000_lock_down_supabase_data_api',
  '20261025010000_add_user_token_version',
  '20261025020000_public_read_indexes',
  '20261025030000_authz_epoch'
);
