-- Keep legacy roles and assignments intact while ensuring all future registrations
-- receive an active NMD role with the complete NMD dashboard permission set.
INSERT INTO "roles" ("name", "label", "is_active", "is_system")
VALUES ('nmd_access', 'NMD Access', TRUE, TRUE)
ON CONFLICT ("name") DO UPDATE
SET
  "label" = EXCLUDED."label",
  "is_active" = TRUE,
  "is_system" = TRUE;

INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT "roles"."id", "permissions"."code"
FROM "roles"
CROSS JOIN "permissions"
WHERE "roles"."name" = 'nmd_access'
  AND "permissions"."code" IN (
    'nmd_dashboard.view',
    'nmd_premium_content.view',
    'nmd_profile.view',
    'nmd_profile.update',
  )
ON CONFLICT ("role_id", "permission_code") DO NOTHING;
