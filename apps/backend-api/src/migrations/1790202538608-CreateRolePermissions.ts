import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateRolePermissions1790202538608 implements MigrationInterface {
  name = "CreateRolePermissions1790202538608";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "role_permissions" (
        "role_id" UUID NOT NULL,
        "permission_code" VARCHAR(100) NOT NULL,
        CONSTRAINT "PK_role_permissions" PRIMARY KEY ("role_id", "permission_code"),
        CONSTRAINT "FK_role_permissions_role_id" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_role_permissions_permission_code" FOREIGN KEY ("permission_code") REFERENCES "permissions"("code") ON DELETE RESTRICT
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_role_permissions_permission_code"
      ON "role_permissions" ("permission_code");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_role_permissions_permission_code";`);
    await queryRunner.query(`DROP TABLE "role_permissions";`);
  }
}
