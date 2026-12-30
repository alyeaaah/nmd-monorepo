-- Remove retired permissions introduced by the retained RBAC migrations.
DELETE FROM "role_permissions"
WHERE "permission_code" IN (
  'safety_side_effects.view', 'safety_side_effects.update',
  'safety_quality_issues.view', 'safety_quality_issues.update',
  'safety_medical_information.view', 'safety_medical_information.update',
  'journals.view', 'journals.create', 'journals.update', 'journals.delete',
  'journal_categories.view', 'journal_categories.create', 'journal_categories.update', 'journal_categories.delete',
  'premium_content.view', 'premium_content.create', 'premium_content.update', 'premium_content.delete',
  'premium_content_categories.view', 'premium_content_categories.create', 'premium_content_categories.update', 'premium_content_categories.delete',
  'nmd_medical_information.view', 'nmd_journals.view', 'nmd_premium_content.view'
);

DELETE FROM "permissions"
WHERE "resource" IN (
  'safety_side_effects', 'safety_quality_issues', 'safety_medical_information',
  'journals', 'journal_categories', 'premium_content', 'premium_content_categories',
  'nmd_medical_information', 'nmd_journals', 'nmd_premium_content'
);
