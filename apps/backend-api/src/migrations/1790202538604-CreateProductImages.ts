import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateProductImages1790202538604 implements MigrationInterface {
  name = "CreateProductImages1790202538604";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "product_images" (
        "id" BIGSERIAL PRIMARY KEY,
        "product_id" BIGINT NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
        "image_url" TEXT NOT NULL,
        "is_primary" BOOLEAN NOT NULL DEFAULT FALSE,
        "sort_order" INT NOT NULL DEFAULT 0,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_product_images_product" ON "product_images" ("product_id")`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "idx_product_images_product"`);
    await queryRunner.query(`DROP TABLE "product_images"`);
  }
}
