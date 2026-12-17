-- "Request Medical Information" in the NMD portal: every registered account
-- may see the medical information requests it submitted (matched by verified
-- email), not only approved NMDs.
INSERT INTO "permissions" ("code", "resource", "action")
VALUES ('nmd_medical_information.view', 'nmd_medical_information', 'view')
ON CONFLICT ("code") DO UPDATE
SET "resource" = EXCLUDED."resource", "action" = EXCLUDED."action";

-- The default registered-user role, plus every role that already opens the
-- NMD portal (nmd_access, admin, superadmin and any custom role).
INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT "roles"."id", 'nmd_medical_information.view'
FROM "roles"
WHERE "roles"."name" = 'user'
   OR "roles"."id" IN (
     SELECT "role_id" FROM "role_permissions" WHERE "permission_code" = 'nmd_dashboard.view'
   )
ON CONFLICT ("role_id", "permission_code") DO NOTHING;
