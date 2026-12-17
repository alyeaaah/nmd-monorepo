-- The default NMD role is system-owned and must never inherit administrator grants.
DELETE FROM "role_permissions"
WHERE "role_id" = (
  SELECT "id"
  FROM "roles"
  WHERE "name" = 'nmd_access'
)
AND "permission_code" NOT IN (
  'nmd_dashboard.view',
  'nmd_premium_content.view',
  'nmd_profile.view',
  'nmd_profile.update',
);
