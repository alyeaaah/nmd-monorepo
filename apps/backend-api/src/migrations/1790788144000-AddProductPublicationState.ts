import { MigrationInterface, QueryRunner } from "typeorm";

export class AddProductPublicationState1790788144000 implements MigrationInterface {
  name = "AddProductPublicationState1790788144000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "publication_status_enum" AS ENUM ('DRAFT', 'PUBLISHED')`,
    );

    await queryRunner.query(
      `ALTER TABLE "products" ADD COLUMN "publication_status" "publication_status_enum" NOT NULL DEFAULT 'DRAFT'`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD COLUMN "published_at" TIMESTAMPTZ`,
    );

    await queryRunner.query(
      `ALTER TABLE "products" ALTER COLUMN "category_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "fk_products_category"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "fk_products_category" FOREIGN KEY ("category_id") REFERENCES "product_categories"("id") ON DELETE SET NULL`,
    );

    await queryRunner.query(
      `ALTER TABLE "products" ALTER COLUMN "dosage_form" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ALTER COLUMN "indication" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ALTER COLUMN "composition" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ALTER COLUMN "package" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ALTER COLUMN "atc_classification" DROP NOT NULL`,
    );

    await queryRunner.query(
      `ALTER TABLE "product_images" ALTER COLUMN "image_url" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_warnings" ALTER COLUMN "label_title" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_warnings" ALTER COLUMN "status" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_warnings" ALTER COLUMN "description" DROP NOT NULL`,
    );

    await queryRunner.query(
      `UPDATE "products" SET "publication_status" = 'PUBLISHED', "published_at" = "updated_at" WHERE "is_active" = TRUE`,
    );

    await queryRunner.query(
      `CREATE INDEX "idx_products_publication_status" ON "products" ("publication_status")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "idx_products_publication_status"`);

    await queryRunner.query(
      `UPDATE "products" SET "is_active" = TRUE WHERE "publication_status" = 'PUBLISHED'`,
    );

    await queryRunner.query(
      `ALTER TABLE "product_warnings" ALTER COLUMN "description" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_warnings" ALTER COLUMN "status" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_warnings" ALTER COLUMN "label_title" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_images" ALTER COLUMN "image_url" SET NOT NULL`,
    );

    await queryRunner.query(
      `ALTER TABLE "products" ALTER COLUMN "atc_classification" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ALTER COLUMN "package" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ALTER COLUMN "composition" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ALTER COLUMN "indication" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ALTER COLUMN "dosage_form" SET NOT NULL`,
    );

    await queryRunner.query(
      `DELETE FROM "products" WHERE "category_id" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ALTER COLUMN "category_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "fk_products_category"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "fk_products_category" FOREIGN KEY ("category_id") REFERENCES "product_categories"("id") ON DELETE RESTRICT`,
    );

    await queryRunner.query(
      `ALTER TABLE "products" DROP COLUMN "published_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP COLUMN "publication_status"`,
    );
    await queryRunner.query(`DROP TYPE "publication_status_enum"`);
  }
}
