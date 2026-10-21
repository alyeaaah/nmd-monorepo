import "dotenv/config";
import { Client } from "pg";

const expectedTables = new Set([
  "_prisma_migrations",
  "permissions",
  "product_categories",
  "product_images",
  "product_warnings",
  "products",
  "role_permissions",
  "roles",
  "spaces",
  "space_memberships",
  "space_posts",
  "space_post_spaces",
  "space_post_attachments",
  "space_post_likes",
  "space_post_comments",
  "user_profiles",
  "typeorm_migrations",
  "user_roles",
  "users",
]);

async function main() {
  const connectionString = process.env.DIRECT_URL;
  if (!connectionString)
    throw new Error("DIRECT_URL is required for preflight");

  const client = new Client({ connectionString });
  await client.connect();

  try {
    const { rows: tables } = await client.query<{ tablename: string }>(`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename
    `);
    const unexpected = tables
      .map((row) => row.tablename)
      .filter((table) => !expectedTables.has(table));

    if (unexpected.length > 0) {
      throw new Error(`Unexpected public tables: ${unexpected.join(", ")}`);
    }

    const { rows: productFks } = await client.query<{
      conname: string;
      definition: string;
    }>(`
      SELECT conname, pg_get_constraintdef(oid) AS definition
      FROM pg_constraint
      WHERE conrelid = 'products'::regclass
        AND contype = 'f'
        AND pg_get_constraintdef(oid) LIKE '%product_categories%'
    `);

    if (
      productFks.length > 0 &&
      !(
        productFks.length === 1 &&
        productFks[0].conname === "fk_products_category" &&
        productFks[0].definition.includes("ON DELETE SET NULL")
      )
    ) {
      throw new Error(
        `Unexpected product category FK state: ${JSON.stringify(productFks)}`,
      );
    }
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
