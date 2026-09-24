import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateProductCategories1790202538602 implements MigrationInterface {
  name = "CreateProductCategories1790202538602";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "product_categories" (
        "id" BIGSERIAL PRIMARY KEY,
        "name" VARCHAR(48) NOT NULL,
        "description" VARCHAR(255),
        "status" BOOLEAN NOT NULL DEFAULT TRUE,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "deleted_at" TIMESTAMPTZ DEFAULT NULL
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_product_categories_deleted_at"
      ON "product_categories" ("deleted_at")
      WHERE "deleted_at" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "idx_product_categories_deleted_at"`);
    await queryRunner.query(`DROP TABLE "product_categories"`);
  }
}
