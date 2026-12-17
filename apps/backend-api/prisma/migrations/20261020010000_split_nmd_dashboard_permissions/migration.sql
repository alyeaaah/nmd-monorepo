-- Add NMD-facing permissions without changing any existing user or profile data.
INSERT INTO "permissions" ("code", "resource", "action")
VALUES
  ('nmd_dashboard.view', 'nmd_dashboard', 'view'),
  ('nmd_premium_content.view', 'nmd_premium_content', 'view'),
  ('nmd_profile.view', 'nmd_profile', 'view'),
  ('nmd_profile.update', 'nmd_profile', 'update')
ON CONFLICT ("code") DO UPDATE
SET "resource" = EXCLUDED."resource", "action" = EXCLUDED."action";

-- Preserve access for roles that could previously open the corresponding NMD pages.
INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT "role_id", 'nmd_dashboard.view'
FROM "role_permissions"
WHERE "permission_code" = 'dashboard.view'
ON CONFLICT ("role_id", "permission_code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_code")
FROM "role_permissions"
ON CONFLICT ("role_id", "permission_code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT "role_id", 'nmd_premium_content.view'
FROM "role_permissions"
WHERE "permission_code" = 'premium_content.view'
ON CONFLICT ("role_id", "permission_code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT "roles"."id", "nmd_permissions"."permission_code"
FROM "roles"
CROSS JOIN (
  VALUES
    ('nmd_profile.view'),
    ('nmd_profile.update')
) AS "nmd_permissions" ("permission_code")
WHERE "roles"."id" IN (
  SELECT "role_id"
  FROM "role_permissions"
  WHERE "permission_code" = 'dashboard.view'
)
ON CONFLICT ("role_id", "permission_code") DO NOTHING;

-- The default public user role receives only NMD-dashboard access.
INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT "roles"."id", "nmd_permissions"."permission_code"
FROM "roles"
CROSS JOIN (
  VALUES
    ('nmd_dashboard.view'),
    ('nmd_premium_content.view'),
    ('nmd_profile.view'),
    ('nmd_profile.update'),
) AS "nmd_permissions" ("permission_code")
WHERE "roles"."name" = 'user'
ON CONFLICT ("role_id", "permission_code") DO NOTHING;
