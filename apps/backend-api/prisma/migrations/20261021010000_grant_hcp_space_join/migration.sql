INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT "roles"."id", "permissions"."code"
FROM "roles"
CROSS JOIN "permissions"
WHERE "roles"."name" = 'hcp_access'
  AND "permissions"."code" = 'spaces.update'
ON CONFLICT ("role_id", "permission_code") DO NOTHING;
