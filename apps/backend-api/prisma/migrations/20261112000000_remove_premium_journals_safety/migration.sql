-- Boilerplate cleanup: remove premium content, journals and safety reporting
-- (side effects, quality issues, medical information requests and the HCP
-- "medical inquiries" built on them), plus HCP bookmarks, which only pointed
-- at that content. Data in these tables is discarded.

-- Permissions that no longer exist in the catalogue.
DELETE FROM "role_permissions"
WHERE "permission_code" IN (
  'safety_side_effects.view', 'safety_side_effects.update',
  'safety_quality_issues.view', 'safety_quality_issues.update',
  'safety_medical_information.view', 'safety_medical_information.update',
  'journals.view', 'journals.create', 'journals.update', 'journals.delete',
  'journal_categories.view', 'journal_categories.create', 'journal_categories.update', 'journal_categories.delete',
  'premium_content.view', 'premium_content.create', 'premium_content.update', 'premium_content.delete',
  'premium_content_categories.view', 'premium_content_categories.create', 'premium_content_categories.update', 'premium_content_categories.delete',
  'hcp_medical_information.view', 'hcp_journals.view', 'hcp_premium_content.view'
);

DELETE FROM "permissions"
WHERE "resource" IN (
  'safety_side_effects', 'safety_quality_issues', 'safety_medical_information',
  'journals', 'journal_categories', 'premium_content', 'premium_content_categories',
  'hcp_medical_information', 'hcp_journals', 'hcp_premium_content'
);

-- Bookmarks only existed for journals and premium content.
DROP TABLE IF EXISTS "bookmarks" CASCADE;
DROP TYPE IF EXISTS "bookmark_content_type_enum";

-- Tables (children first; CASCADE also drops their FKs and indexes).
DROP TABLE IF EXISTS "journal_reads" CASCADE;
DROP TABLE IF EXISTS "journals" CASCADE;
DROP TABLE IF EXISTS "journal_categories" CASCADE;
DROP TABLE IF EXISTS "premium_contents" CASCADE;
DROP TABLE IF EXISTS "safety-reports-medical-conversation-attachments" CASCADE;
DROP TABLE IF EXISTS "safety-reports-medical-conversation" CASCADE;
DROP TABLE IF EXISTS "safety-reports-medical" CASCADE;
DROP TABLE IF EXISTS "safety-report-attachments" CASCADE;
DROP TABLE IF EXISTS "safety-reports-log-comments" CASCADE;
DROP TABLE IF EXISTS "safety-reports-logs" CASCADE;
DROP TABLE IF EXISTS "safety-reports" CASCADE;

DROP TYPE IF EXISTS "journal_access_type_enum";
DROP TYPE IF EXISTS "journal_copyright_status_enum";
DROP TYPE IF EXISTS "premium_content_type_enum";
DROP TYPE IF EXISTS "premium_content_access_type_enum";
DROP TYPE IF EXISTS "premium_content_copyright_status_enum";
DROP TYPE IF EXISTS "safety_report_type_enum";
DROP TYPE IF EXISTS "safety_report_status_enum";
DROP TYPE IF EXISTS "safety_medical_status_enum";
