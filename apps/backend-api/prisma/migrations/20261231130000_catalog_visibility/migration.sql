BEGIN;
CREATE TABLE public.catalog_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  show_products boolean NOT NULL DEFAULT false
);
INSERT INTO public.catalog_settings (id) VALUES (1);
ALTER TABLE public.catalog_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.catalog_settings FROM PUBLIC;
DO $$
DECLARE
  runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role', true), ''),
    CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_role') THEN 'app_role' ELSE current_user::text END);
  api_role text;
BEGIN
  IF runtime_role IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'Catalog settings require a private API role';
  END IF;
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON public.catalog_settings FROM %I', api_role);
    END IF;
  END LOOP;
  EXECUTE format('GRANT SELECT, UPDATE (show_products) ON public.catalog_settings TO %I', runtime_role);
  EXECUTE format('CREATE POLICY catalog_read ON public.catalog_settings FOR SELECT TO %I USING (id = 1)', runtime_role);
  EXECUTE format('CREATE POLICY catalog_update ON public.catalog_settings FOR UPDATE TO %I USING (id = 1) WITH CHECK (id = 1)', runtime_role);
END $$;
COMMIT;
