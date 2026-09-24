import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateProductWarnings1790202538605 implements MigrationInterface {
  name = "CreateProductWarnings1790202538605";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "warning_status_enum" AS ENUM ('CONSULT_DOCTOR', 'NOT_RECOMMENDED')`
    );
    await queryRunner.query(`
      CREATE TABLE "product_warnings" (
        "id" BIGSERIAL PRIMARY KEY,
        "product_id" BIGINT NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
        "label_title" VARCHAR(100) NOT NULL,
        "status" "warning_status_enum" NOT NULL,
        "description" TEXT NOT NULL,
        "sort_order" INT NOT NULL DEFAULT 0,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_product_warnings_product" ON "product_warnings" ("product_id")`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "idx_product_warnings_product"`);
    await queryRunner.query(`DROP TABLE "product_warnings"`);
    await queryRunner.query(`DROP TYPE "warning_status_enum"`);
  }
}
