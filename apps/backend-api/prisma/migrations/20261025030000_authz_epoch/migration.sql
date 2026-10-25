-- Authorization epoch: lets the API cache resolved auth contexts in-process
-- while keeping revocation immediate. Any write that can change what a user is
-- allowed to do bumps the epoch; the API compares it (one PK lookup) before
-- trusting a cached context.

CREATE TABLE "authz_state" (
  "id" SMALLINT NOT NULL DEFAULT 1,
  "epoch" BIGINT NOT NULL DEFAULT 0,
  CONSTRAINT "authz_state_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CHK_authz_state_singleton" CHECK ("id" = 1)
);

INSERT INTO "authz_state" ("id", "epoch") VALUES (1, 0) ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION "bump_authz_epoch"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "authz_state" SET "epoch" = "epoch" + 1 WHERE "id" = 1;
  RETURN NULL;
END
$$;

CREATE TRIGGER "trg_user_roles_authz_epoch"
  AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "user_roles"
  FOR EACH STATEMENT EXECUTE FUNCTION "bump_authz_epoch"();

CREATE TRIGGER "trg_roles_authz_epoch"
  AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "roles"
  FOR EACH STATEMENT EXECUTE FUNCTION "bump_authz_epoch"();

CREATE TRIGGER "trg_role_permissions_authz_epoch"
  AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "role_permissions"
  FOR EACH STATEMENT EXECUTE FUNCTION "bump_authz_epoch"();

CREATE TRIGGER "trg_user_profiles_authz_epoch"
  AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "user_profiles"
  FOR EACH STATEMENT EXECUTE FUNCTION "bump_authz_epoch"();

CREATE TRIGGER "trg_users_authz_epoch"
  AFTER UPDATE OF "token_version" OR DELETE ON "users"
  FOR EACH STATEMENT EXECUTE FUNCTION "bump_authz_epoch"();

-- Same Data API lockdown as every other table (see 20261025000000).
ALTER TABLE "authz_state" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  runtime_role text := COALESCE(NULLIF(current_setting('dx.runtime_role', true), ''),
    CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_role') THEN 'app_role' ELSE current_user::text END);
  runtime_bypasses boolean;
BEGIN
  SELECT rolbypassrls OR rolsuper INTO runtime_bypasses FROM pg_roles WHERE rolname = runtime_role;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Runtime role "%" does not exist (set dx.runtime_role).', runtime_role;
  END IF;
  IF NOT runtime_bypasses THEN
    EXECUTE format(
      'CREATE POLICY api_runtime_all ON "authz_state" FOR ALL TO %I USING (true) WITH CHECK (true)',
      runtime_role
    );
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "authz_state" FROM anon;
    REVOKE ALL ON FUNCTION "bump_authz_epoch"() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON "authz_state" FROM authenticated;
    REVOKE ALL ON FUNCTION "bump_authz_epoch"() FROM authenticated;
  END IF;
END
$$;
