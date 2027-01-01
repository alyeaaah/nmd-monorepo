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
  ["nmd_requests.view", "nmd_requests", "view"],
  ["nmd_requests.update", "nmd_requests", "update"],
  ["nmd_dashboard.view", "nmd_dashboard", "view"],
  ["nmd_profile.view", "nmd_profile", "view"],
  ["nmd_profile.update", "nmd_profile", "update"],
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
  ["news.publish", "news", "publish"],
  ["news.upload", "news", "upload"],
  ["news.generate", "news", "generate"],
  ["media_assets.view", "media_assets", "view"],
  ["media_assets.update", "media_assets", "update"],
  ["media_assets.delete", "media_assets", "delete"],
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
      VALUES ('admin', 'Admin', TRUE, TRUE), ('nmd_access', 'NMD Access', TRUE, TRUE)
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
        AND "permissions"."code" NOT IN ('news.publish', 'news.generate')
      ON CONFLICT ("role_id", "permission_code") DO NOTHING
    `);

    // Dedicated grant bootstrap: only the existing superadmin can delegate
    // generation; it never adds publishing or management grants.
    await client.query(`
      INSERT INTO "role_permissions" ("role_id", "permission_code")
      SELECT id, 'news.generate' FROM roles WHERE name='superadmin'
      ON CONFLICT DO NOTHING
    `);

    await client.query(`
      INSERT INTO "role_permissions" ("role_id", "permission_code")
      SELECT "roles"."id", "permissions"."code"
      FROM "roles"
      CROSS JOIN "permissions"
      WHERE "roles"."name" = 'nmd_access'
        AND "permissions"."code" IN (
          'nmd_dashboard.view',
          'nmd_profile.view',
          'nmd_profile.update'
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
