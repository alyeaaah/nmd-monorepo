-- Run BEFORE `pnpm migration:run`. Captures the state the 2026-10-25 migrations
-- change irreversibly (grants, RLS flags, duplicate news slugs) into a
-- dedicated schema that is never exposed through the Data API.
CREATE SCHEMA IF NOT EXISTS dx_rollback;
REVOKE ALL ON SCHEMA dx_rollback FROM PUBLIC;

DROP TABLE IF EXISTS dx_rollback.table_rls;
CREATE TABLE dx_rollback.table_rls AS
SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r','p');

DROP TABLE IF EXISTS dx_rollback.grants;
CREATE TABLE dx_rollback.grants AS
SELECT 'TABLE'::text AS kind, table_name AS obj, grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND grantee IN ('anon','authenticated')
UNION ALL
SELECT 'SEQUENCE', object_name, grantee, privilege_type
FROM information_schema.usage_privileges
WHERE object_schema = 'public' AND object_type = 'SEQUENCE' AND grantee IN ('anon','authenticated')
UNION ALL
SELECT 'FUNCTION', p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', r.rolname, 'EXECUTE'
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
CROSS JOIN pg_roles r
WHERE n.nspname = 'public' AND r.rolname IN ('anon','authenticated')
  AND has_function_privilege(r.oid, p.oid, 'EXECUTE');

DROP TABLE IF EXISTS dx_rollback.default_acl;
CREATE TABLE dx_rollback.default_acl AS
SELECT pg_get_userbyid(d.defaclrole) AS owner, d.defaclobjtype, d.defaclacl::text AS acl
FROM pg_default_acl d JOIN pg_namespace n ON n.oid = d.defaclnamespace
WHERE n.nspname = 'public';

DROP TABLE IF EXISTS dx_rollback.news_slugs;
CREATE TABLE dx_rollback.news_slugs AS SELECT id, slug FROM news;

DROP TABLE IF EXISTS dx_rollback.policies;
CREATE TABLE dx_rollback.policies AS
SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public';
