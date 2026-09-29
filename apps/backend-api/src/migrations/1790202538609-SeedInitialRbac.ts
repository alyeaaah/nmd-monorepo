import { MigrationInterface, QueryRunner } from "typeorm";

const initialPermissions = [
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
  ["ai_assistant.view", "ai_assistant", "view"],
  ["ai_assistant.update", "ai_assistant", "update"],
  ["products.view", "products", "view"],
  ["products.create", "products", "create"],
  ["products.update", "products", "update"],
  ["products.delete", "products", "delete"],
  ["product_categories.view", "product_categories", "view"],
  ["product_categories.create", "product_categories", "create"],
  ["product_categories.update", "product_categories", "update"],
  ["product_categories.delete", "product_categories", "delete"],
  ["news.view", "news", "view"],
  ["news.create", "news", "create"],
  ["news.update", "news", "update"],
  ["news.delete", "news", "delete"],
  ["news_categories.view", "news_categories", "view"],
  ["news_categories.create", "news_categories", "create"],
  ["news_categories.update", "news_categories", "update"],
  ["news_categories.delete", "news_categories", "delete"],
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
  ["premium_content_categories.delete", "premium_content_categories", "delete"]
] as const;

export class SeedInitialRbac1790202538609 implements MigrationInterface {
  name = "SeedInitialRbac1790202538609";

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [code, resource, action] of initialPermissions) {
      await queryRunner.query(
        `
          INSERT INTO "permissions" ("code", "resource", "action")
          VALUES ($1, $2, $3)
          ON CONFLICT ("code") DO NOTHING;
        `,
        [code, resource, action]
      );
    }

    await queryRunner.query(`
      UPDATE "roles"
      SET "is_system" = TRUE
      WHERE "name" IN ('admin', 'user');
    `);

    await queryRunner.query(`
      INSERT INTO "role_permissions" ("role_id", "permission_code")
      SELECT "roles"."id", "permissions"."code"
      FROM "roles"
      CROSS JOIN "permissions"
      WHERE "roles"."name" = 'admin'
        AND "permissions"."code" = ANY($1)
      ON CONFLICT ("role_id", "permission_code") DO NOTHING;
    `, [initialPermissions.map(([code]) => code)]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const permissionCodes = initialPermissions.map(([code]) => code);

    await queryRunner.query(
      `
        DELETE FROM "role_permissions"
        WHERE "permission_code" = ANY($1);
      `,
      [permissionCodes]
    );
    await queryRunner.query(
      `
        DELETE FROM "permissions"
        WHERE "code" = ANY($1);
      `,
      [permissionCodes]
    );
    await queryRunner.query(`
      UPDATE "roles"
      SET "is_system" = FALSE
      WHERE "name" IN ('admin', 'user');
    `);
  }
}
