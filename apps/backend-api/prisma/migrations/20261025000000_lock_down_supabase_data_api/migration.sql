-- Lock down the Supabase Data API (PostgREST) surface.
--
-- Nothing in this codebase talks to PostgREST: every read/write goes through
-- the Express API via Prisma. Supabase nevertheless grants the `anon` and
-- `authenticated` roles access to objects in `public` by default, and without
-- RLS anyone holding the (public) anon key could query e.g. `users`.
--
-- This migration:
--   1. enables RLS on every table in `public`;
--   2. adds a single allow-all policy for the API runtime role only;
--   3. revokes every privilege `anon` / `authenticated` hold in `public`, now
--      and for objects created later by the migrating role.
--
-- Runtime role: defaults to `app_role` (see .env.example). Override per
-- database BEFORE deploying if your runtime connects as a different role:
--   ALTER DATABASE postgres SET dx.runtime_role = 'my_runtime_role';
-- The migration fails loudly if that role does not exist, rather than locking
-- the API out of its own tables.
--
-- Every FUTURE migration that creates a table must also run:
--   ALTER TABLE "<table>" ENABLE ROW LEVEL SECURITY;
--   CREATE POLICY api_runtime_all ON "<table>" FOR ALL TO app_role USING (true) WITH CHECK (true);
-- `pnpm --filter backend-api test:smoke` fails if either is missing.

DO $$
DECLARE
  runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role', true), ''),
    CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_role') THEN 'app_role' ELSE current_user::text END);
  runtime_bypasses boolean;
  t record;
BEGIN
  SELECT rolbypassrls OR rolsuper INTO runtime_bypasses
  FROM pg_roles WHERE rolname = runtime_role;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Runtime role "%" does not exist. Create it, or set dx.runtime_role to the role in DATABASE_URL, then re-run.',
      runtime_role;
  END IF;

  FOR t IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.relname);
    EXECUTE format('DROP POLICY IF EXISTS api_runtime_all ON public.%I', t.relname);
    IF NOT runtime_bypasses THEN
      EXECUTE format(
        'CREATE POLICY api_runtime_all ON public.%I FOR ALL TO %I USING (true) WITH CHECK (true)',
        t.relname, runtime_role
      );
    END IF;
  END LOOP;
END
$$;

DO $$
DECLARE
  api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', api_role);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', api_role);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', api_role);
      -- Supabase also installs default grants for objects created by `postgres`.
      -- Only possible when the migrating role is (a member of) postgres.
      BEGIN
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM %I', api_role);
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', api_role);
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', api_role);
      EXCEPTION WHEN insufficient_privilege OR undefined_object THEN
        RAISE NOTICE 'Skipped default-privilege revoke FOR ROLE postgres (%). Remove `public` from Supabase exposed schemas instead.', SQLERRM;
      END;
    END IF;
  END LOOP;
END
$$;
