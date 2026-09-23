import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAuthFieldsToUsers1790101854310 implements MigrationInterface {
  name = "AddAuthFieldsToUsers1790101854310";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD COLUMN "passwordHash" varchar(255),
      ADD COLUMN "authProvider" varchar(32) NOT NULL DEFAULT 'credentials',
      ADD COLUMN "googleId" varchar(255),
      ADD COLUMN "passwordResetTokenHash" varchar(255),
      ADD COLUMN "passwordResetExpiresAt" TIMESTAMP,
      ADD COLUMN "emailVerifiedAt" TIMESTAMP;
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_users_google_id" ON "users" ("googleId") WHERE "googleId" IS NOT NULL;`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_users_google_id";`);
    await queryRunner.query(`
      ALTER TABLE "users"
      DROP COLUMN "emailVerifiedAt",
      DROP COLUMN "passwordResetExpiresAt",
      DROP COLUMN "passwordResetTokenHash",
      DROP COLUMN "googleId",
      DROP COLUMN "authProvider",
      DROP COLUMN "passwordHash";
    `);
  }
}
