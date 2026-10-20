-- The default HCP role is system-owned and must never inherit administrator grants.
DELETE FROM "role_permissions"
WHERE "role_id" = (
  SELECT "id"
  FROM "roles"
  WHERE "name" = 'hcp_access'
)
AND "permission_code" NOT IN (
  'hcp_dashboard.view',
  'hcp_journals.view',
  'hcp_premium_content.view',
  'hcp_profile.view',
  'hcp_profile.update',
  'spaces.view',
  'ai_assistant.view'
);
