-- "Request Medical Information" in the HCP portal: every registered account
-- may see the medical information requests it submitted (matched by verified
-- email), not only approved HCPs.
INSERT INTO "permissions" ("code", "resource", "action")
VALUES ('hcp_medical_information.view', 'hcp_medical_information', 'view')
ON CONFLICT ("code") DO UPDATE
SET "resource" = EXCLUDED."resource", "action" = EXCLUDED."action";

-- The default registered-user role, plus every role that already opens the
-- HCP portal (hcp_access, admin, superadmin and any custom role).
INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT "roles"."id", 'hcp_medical_information.view'
FROM "roles"
WHERE "roles"."name" = 'user'
   OR "roles"."id" IN (
     SELECT "role_id" FROM "role_permissions" WHERE "permission_code" = 'hcp_dashboard.view'
   )
ON CONFLICT ("role_id", "permission_code") DO NOTHING;
