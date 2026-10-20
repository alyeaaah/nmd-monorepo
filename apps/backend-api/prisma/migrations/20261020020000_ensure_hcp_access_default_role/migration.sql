-- Keep legacy roles and assignments intact while ensuring all future registrations
-- receive an active HCP role with the complete HCP dashboard permission set.
INSERT INTO "roles" ("name", "label", "is_active", "is_system")
VALUES ('hcp_access', 'HCP Access', TRUE, TRUE)
ON CONFLICT ("name") DO UPDATE
SET
  "label" = EXCLUDED."label",
  "is_active" = TRUE,
  "is_system" = TRUE;

INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT "roles"."id", "permissions"."code"
FROM "roles"
CROSS JOIN "permissions"
WHERE "roles"."name" = 'hcp_access'
  AND "permissions"."code" IN (
    'hcp_dashboard.view',
    'hcp_journals.view',
    'hcp_premium_content.view',
    'hcp_profile.view',
    'hcp_profile.update',
    'spaces.view',
    'ai_assistant.view'
  )
ON CONFLICT ("role_id", "permission_code") DO NOTHING;
