import { MigrationInterface, QueryRunner } from "typeorm";

export class AddStaffInvitationTokens1790202538612 implements MigrationInterface {
  name = "AddStaffInvitationTokens1790202538612";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "staff_profiles"
      ADD COLUMN "invitation_token_hash" varchar(64),
      ADD COLUMN "invitation_expires_at" TIMESTAMP,
      ADD COLUMN "invitation_consumed_at" TIMESTAMP;
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_staff_profiles_invitation_token_hash" ON "staff_profiles" ("invitation_token_hash");`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "IDX_staff_profiles_invitation_token_hash";`,
    );
    await queryRunner.query(`
      ALTER TABLE "staff_profiles"
      DROP COLUMN "invitation_consumed_at",
      DROP COLUMN "invitation_expires_at",
      DROP COLUMN "invitation_token_hash";
    `);
  }
}
