ALTER TABLE "permissions" DROP CONSTRAINT "CHK_permissions_action";
ALTER TABLE "permissions" ADD CONSTRAINT "CHK_permissions_action"
  CHECK ("action" IN ('view', 'create', 'update', 'delete')
    OR "code" = 'news.publish'
    OR ("code" = 'news.upload' AND "resource" = 'news' AND "action" = 'upload'));

INSERT INTO "permissions" ("code", "resource", "action")
VALUES ('news.upload', 'news', 'upload')
ON CONFLICT ("code") DO NOTHING;

-- Only existing built-in newsroom/administration roles with news view.
-- Custom editorial roles can receive this grant through role management.
INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT r."id", 'news.upload'
FROM "roles" r
JOIN "role_permissions" rp ON rp."role_id" = r."id" AND rp."permission_code" = 'news.view'
WHERE r."name" IN ('admin', 'superadmin', 'publishing_editor')
ON CONFLICT DO NOTHING;
