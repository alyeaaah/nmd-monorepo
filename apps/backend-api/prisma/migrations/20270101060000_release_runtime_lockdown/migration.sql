-- Additive release security guard: the Express API uses a distinct non-bypass
-- runtime role. Never repair a missing runtime by silently using the owner.
BEGIN;
DO $$
DECLARE
  runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role', true), ''), 'app_role');
  runtime_oid oid;
  runtime_bypass boolean;
  api_role text;
  t text;
BEGIN
  SELECT oid, rolsuper OR rolbypassrls INTO runtime_oid, runtime_bypass
    FROM pg_roles WHERE rolname = runtime_role AND rolcanlogin;
  IF runtime_oid IS NULL OR runtime_bypass OR runtime_role IN ('anon','authenticated',current_user::text) THEN
    RAISE EXCEPTION 'Configure a distinct non-superuser, non-bypass login runtime role before release';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class WHERE relnamespace = 'public'::regnamespace
      AND relkind IN ('r','p') AND pg_has_role(runtime_oid,relowner,'MEMBER')) THEN
    RAISE EXCEPTION 'Runtime must not own or inherit an application table owner';
  END IF;
  -- The dosage_forms migration was introduced after the initial RLS lockdown.
  -- Retain records and add the same private Express-only policy.
  ALTER TABLE public.dosage_forms ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON public.dosage_forms FROM PUBLIC;
  DROP POLICY IF EXISTS api_runtime_all ON public.dosage_forms;
  EXECUTE format('CREATE POLICY api_runtime_all ON public.dosage_forms FOR ALL TO %I USING (true) WITH CHECK (true)',runtime_role);

  -- Bootstrap role ACLs required by existing application domains. More recent
  -- revision/event/media/generation/outbox tables keep their precise existing
  -- grants and RLS policies; this migration never broadens those append-only ACLs.
  EXECUTE format('GRANT USAGE ON SCHEMA public TO %I',runtime_role);
  FOREACH t IN ARRAY ARRAY['users','roles','user_profiles','user_roles','role_permissions',
      'news','news_categories','product_categories','products','product_images','product_warnings',
      'dosage_forms','contact-submissions'] LOOP
    EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO %I',t,runtime_role);
  END LOOP;
  EXECUTE format('GRANT SELECT ON public.permissions TO %I',runtime_role);
  EXECUTE format('GRANT SELECT,UPDATE ON public.authz_state TO %I',runtime_role);
  FOREACH t IN ARRAY ARRAY['contact-submissions_id_seq','news_categories_id_seq','news_id_seq',
      'product_categories_id_seq','product_images_id_seq','product_warnings_id_seq','products_id_seq'] LOOP
    EXECUTE format('GRANT USAGE,SELECT ON SEQUENCE public.%I TO %I',t,runtime_role);
  END LOOP;

  -- The ledger is migration-owner only. Explicitly remove the old broad
  -- runtime policy created by the initial generic RLS migration.
  ALTER TABLE public._prisma_migrations ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS api_runtime_all ON public._prisma_migrations;
  EXECUTE format('REVOKE ALL ON public._prisma_migrations FROM %I',runtime_role);
  REVOKE ALL ON public._prisma_migrations FROM PUBLIC;

  FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I',api_role);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I',api_role);
    END IF;
  END LOOP;
END $$;
COMMIT;
