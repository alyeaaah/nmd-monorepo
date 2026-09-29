import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterRolesForRbac1790202538606 implements MigrationInterface {
  name = "AlterRolesForRbac1790202538606";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "roles" ADD "description" TEXT;`);
    await queryRunner.query(`ALTER TABLE "roles" ADD "is_active" BOOLEAN NOT NULL DEFAULT TRUE;`);
    await queryRunner.query(`ALTER TABLE "roles" ADD "is_system" BOOLEAN NOT NULL DEFAULT FALSE;`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "roles" DROP COLUMN "is_system";`);
    await queryRunner.query(`ALTER TABLE "roles" DROP COLUMN "is_active";`);
    await queryRunner.query(`ALTER TABLE "roles" DROP COLUMN "description";`);
  }
}
