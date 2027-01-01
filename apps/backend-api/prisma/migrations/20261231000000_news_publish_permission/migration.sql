ALTER TABLE "permissions" DROP CONSTRAINT "CHK_permissions_action";
ALTER TABLE "permissions" ADD CONSTRAINT "CHK_permissions_action"
  CHECK ("action" IN ('view', 'create', 'update', 'delete') OR "code" = 'news.publish');

INSERT INTO "permissions" ("code", "resource", "action")
VALUES ('news.view', 'news', 'view'),
       ('news.update', 'news', 'update'),
       ('news.publish', 'news', 'publish')
ON CONFLICT ("code") DO NOTHING;

-- Assign this role explicitly to publishing editors. No user is assigned here.
INSERT INTO "roles" ("name", "label", "is_active", "is_system")
VALUES ('publishing_editor', 'Publishing Editor', TRUE, FALSE)
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT "id", grant_code
FROM "roles"
CROSS JOIN (VALUES ('news.view'), ('news.update'), ('news.publish')) AS grants(grant_code)
WHERE "name" = 'publishing_editor'
ON CONFLICT DO NOTHING;
