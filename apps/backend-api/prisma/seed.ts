import "dotenv/config";
import { Client } from "pg";

const permissions = [
  ["dashboard.view", "dashboard", "view"],
  ["cms_staff.view", "cms_staff", "view"],
  ["cms_staff.create", "cms_staff", "create"],
  ["cms_staff.update", "cms_staff", "update"],
  ["cms_staff.delete", "cms_staff", "delete"],
  ["roles.view", "roles", "view"],
  ["roles.create", "roles", "create"],
  ["roles.update", "roles", "update"],
  ["roles.delete", "roles", "delete"],
  ["hcp_requests.view", "hcp_requests", "view"],
  ["hcp_requests.update", "hcp_requests", "update"],
  ["safety_side_effects.view", "safety_side_effects", "view"],
  ["safety_side_effects.update", "safety_side_effects", "update"],
  ["safety_quality_issues.view", "safety_quality_issues", "view"],
  ["safety_quality_issues.update", "safety_quality_issues", "update"],
  ["safety_medical_information.view", "safety_medical_information", "view"],
  ["safety_medical_information.update", "safety_medical_information", "update"],
  ["spaces.view", "spaces", "view"],
  ["spaces.update", "spaces", "update"],
  ["space_management.view", "space_management", "view"],
  ["space_management.create", "space_management", "create"],
  ["space_management.update", "space_management", "update"],
  ["space_management.delete", "space_management", "delete"],
  ["post_management.view", "post_management", "view"],
  ["post_management.create", "post_management", "create"],
  ["post_management.update", "post_management", "update"],
  ["post_management.delete", "post_management", "delete"],
  ["space_members.view", "space_members", "view"],
  ["space_members.update", "space_members", "update"],
  ["ai_assistant.view", "ai_assistant", "view"],
  ["ai_assistant.update", "ai_assistant", "update"],
  ["hcp_dashboard.view", "hcp_dashboard", "view"],
  ["hcp_journals.view", "hcp_journals", "view"],
  ["hcp_premium_content.view", "hcp_premium_content", "view"],
  ["hcp_profile.view", "hcp_profile", "view"],
  ["hcp_profile.update", "hcp_profile", "update"],
  ["products.view", "products", "view"],
  ["products.create", "products", "create"],
  ["products.update", "products", "update"],
  ["products.delete", "products", "delete"],
  ["product_categories.view", "product_categories", "view"],
  ["product_categories.create", "product_categories", "create"],
  ["product_categories.update", "product_categories", "update"],
  ["product_categories.delete", "product_categories", "delete"],
  ["news_categories.view", "news_categories", "view"],
  ["news_categories.create", "news_categories", "create"],
  ["news_categories.update", "news_categories", "update"],
  ["news_categories.delete", "news_categories", "delete"],
  ["news.view", "news", "view"],
  ["news.create", "news", "create"],
  ["news.update", "news", "update"],
  ["news.delete", "news", "delete"],
  ["journals.view", "journals", "view"],
  ["journals.create", "journals", "create"],
  ["journals.update", "journals", "update"],
  ["journals.delete", "journals", "delete"],
  ["journal_categories.view", "journal_categories", "view"],
  ["journal_categories.create", "journal_categories", "create"],
  ["journal_categories.update", "journal_categories", "update"],
  ["journal_categories.delete", "journal_categories", "delete"],
  ["premium_content.view", "premium_content", "view"],
  ["premium_content.create", "premium_content", "create"],
  ["premium_content.update", "premium_content", "update"],
  ["premium_content.delete", "premium_content", "delete"],
  ["premium_content_categories.view", "premium_content_categories", "view"],
  ["premium_content_categories.create", "premium_content_categories", "create"],
  ["premium_content_categories.update", "premium_content_categories", "update"],
  ["premium_content_categories.delete", "premium_content_categories", "delete"],
] as const;

const superadminId = "7b6a2483-fb7a-4e2a-b3c9-78e4a5d99e57";

async function main() {
  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!connectionString)
    throw new Error("DIRECT_URL or DATABASE_URL is required");

  const client = new Client({ connectionString });
  await client.connect();

  try {
    await client.query("BEGIN");
    await client.query(`
      INSERT INTO "roles" ("name", "label", "is_active", "is_system")
      VALUES ('admin', 'Admin', TRUE, TRUE), ('hcp_access', 'HCP Access', TRUE, TRUE)
      ON CONFLICT ("name") DO UPDATE SET "is_system" = TRUE
    `);

    await client.query(
      `
        INSERT INTO "roles" ("id", "name", "label", "description", "is_active", "is_system")
        VALUES ($1, 'superadmin', 'Super Admin', 'Full access to internal dashboard modules (seeded role).', TRUE, TRUE)
        ON CONFLICT ("name") DO UPDATE
        SET "is_system" = TRUE, "is_active" = TRUE
      `,
      [superadminId],
    );

    for (const [code, resource, action] of permissions) {
      await client.query(
        `
          INSERT INTO "permissions" ("code", "resource", "action")
          VALUES ($1, $2, $3)
          ON CONFLICT ("code") DO UPDATE
          SET "resource" = EXCLUDED."resource", "action" = EXCLUDED."action"
        `,
        [code, resource, action],
      );
    }

    await client.query(`
      INSERT INTO "role_permissions" ("role_id", "permission_code")
      SELECT "roles"."id", "permissions"."code"
      FROM "roles"
      CROSS JOIN "permissions"
      WHERE "roles"."name" IN ('admin', 'superadmin')
      ON CONFLICT ("role_id", "permission_code") DO NOTHING
    `);

    await client.query(`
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
          'spaces.update',
          'ai_assistant.view'
        )
      ON CONFLICT ("role_id", "permission_code") DO NOTHING
    `);

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
