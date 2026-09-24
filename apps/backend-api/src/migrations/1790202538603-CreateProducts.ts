import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateProducts1790202538603 implements MigrationInterface {
  name = "CreateProducts1790202538603";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);
    await queryRunner.query(`CREATE TYPE "dosage_form_enum" AS ENUM ('tablet', 'syrup')`);
    await queryRunner.query(`
      CREATE TABLE "products" (
        "id" BIGSERIAL PRIMARY KEY,
        "category_id" BIGINT NOT NULL REFERENCES "product_categories"("id") ON DELETE RESTRICT,
        "name" VARCHAR(255) NOT NULL,
        "dosage_form" "dosage_form_enum" NOT NULL,
        "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
        "indication" TEXT NOT NULL,
        "composition" TEXT NOT NULL,
        "package" VARCHAR(255) NOT NULL,
        "flavour" VARCHAR(100),
        "atc_classification" VARCHAR(50) NOT NULL,
        "dosages" JSONB NOT NULL DEFAULT '[]'::jsonb,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "deleted_at" TIMESTAMPTZ DEFAULT NULL
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_products_deleted_at"
      ON "products" ("deleted_at")
      WHERE "deleted_at" IS NULL
    `);
    await queryRunner.query(`CREATE INDEX "idx_products_category" ON "products" ("category_id")`);
    await queryRunner.query(`CREATE INDEX "idx_products_dosages" ON "products" USING gin ("dosages")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "idx_products_dosages"`);
    await queryRunner.query(`DROP INDEX "idx_products_category"`);
    await queryRunner.query(`DROP INDEX "idx_products_deleted_at"`);
    await queryRunner.query(`DROP TABLE "products"`);
    await queryRunner.query(`DROP TYPE "dosage_form_enum"`);
  }
}
