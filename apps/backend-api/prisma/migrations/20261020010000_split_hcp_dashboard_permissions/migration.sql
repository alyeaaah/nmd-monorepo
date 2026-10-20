-- Add HCP-facing permissions without changing any existing user or profile data.
INSERT INTO "permissions" ("code", "resource", "action")
VALUES
  ('spaces.view', 'spaces', 'view'),
  ('ai_assistant.view', 'ai_assistant', 'view'),
  ('hcp_dashboard.view', 'hcp_dashboard', 'view'),
  ('hcp_journals.view', 'hcp_journals', 'view'),
  ('hcp_premium_content.view', 'hcp_premium_content', 'view'),
  ('hcp_profile.view', 'hcp_profile', 'view'),
  ('hcp_profile.update', 'hcp_profile', 'update')
ON CONFLICT ("code") DO UPDATE
SET "resource" = EXCLUDED."resource", "action" = EXCLUDED."action";

-- Preserve access for roles that could previously open the corresponding HCP pages.
INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT "role_id", 'hcp_dashboard.view'
FROM "role_permissions"
WHERE "permission_code" = 'dashboard.view'
ON CONFLICT ("role_id", "permission_code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT "role_id", 'hcp_journals.view'
FROM "role_permissions"
WHERE "permission_code" = 'journals.view'
ON CONFLICT ("role_id", "permission_code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT "role_id", 'hcp_premium_content.view'
FROM "role_permissions"
WHERE "permission_code" = 'premium_content.view'
ON CONFLICT ("role_id", "permission_code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT "roles"."id", "hcp_permissions"."permission_code"
FROM "roles"
CROSS JOIN (
  VALUES
    ('hcp_profile.view'),
    ('hcp_profile.update')
) AS "hcp_permissions" ("permission_code")
WHERE "roles"."id" IN (
  SELECT "role_id"
  FROM "role_permissions"
  WHERE "permission_code" = 'dashboard.view'
)
ON CONFLICT ("role_id", "permission_code") DO NOTHING;

-- The default public user role receives only HCP-dashboard access.
INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT "roles"."id", "hcp_permissions"."permission_code"
FROM "roles"
CROSS JOIN (
  VALUES
    ('hcp_dashboard.view'),
    ('hcp_journals.view'),
    ('hcp_premium_content.view'),
    ('hcp_profile.view'),
    ('hcp_profile.update'),
    ('spaces.view'),
    ('ai_assistant.view')
) AS "hcp_permissions" ("permission_code")
WHERE "roles"."name" = 'user'
ON CONFLICT ("role_id", "permission_code") DO NOTHING;
