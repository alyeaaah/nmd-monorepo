import { MigrationInterface, QueryRunner } from "typeorm";

export class CreatePermissions1790202538607 implements MigrationInterface {
  name = "CreatePermissions1790202538607";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "permissions" (
        "code" VARCHAR(100) NOT NULL,
        "resource" VARCHAR(64) NOT NULL,
        "action" VARCHAR(16) NOT NULL,
        CONSTRAINT "PK_permissions_code" PRIMARY KEY ("code"),
        CONSTRAINT "UQ_permissions_resource_action" UNIQUE ("resource", "action"),
        CONSTRAINT "CHK_permissions_action" CHECK ("action" IN ('view', 'create', 'update', 'delete')),
        CONSTRAINT "CHK_permissions_code" CHECK ("code" = "resource" || '.' || "action")
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "permissions";`);
  }
}
