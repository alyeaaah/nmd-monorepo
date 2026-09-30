import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateStaffProfiles1790202538611 implements MigrationInterface {
  name = "CreateStaffProfiles1790202538611";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "staff_profiles" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "phone" varchar(32),
        "is_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
        "onboarding_state" varchar(16) NOT NULL DEFAULT 'waiting',
        "invited_at" TIMESTAMP,
        "accepted_at" TIMESTAMP,
        "disabled_at" TIMESTAMP,
        "removed_at" TIMESTAMP,
        "removal_reason" TEXT,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_staff_profiles_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_staff_profiles_user_id" UNIQUE ("user_id"),
        CONSTRAINT "CHK_staff_profiles_onboarding_state" CHECK ("onboarding_state" IN ('waiting', 'active', 'inactive')),
        CONSTRAINT "FK_staff_profiles_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      );
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_staff_profiles_user_id" ON "staff_profiles" ("user_id");`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_staff_profiles_onboarding_state" ON "staff_profiles" ("onboarding_state");`,
    );

    await queryRunner.query(`
      INSERT INTO "staff_profiles" (
        "user_id",
        "phone",
        "is_enabled",
        "onboarding_state",
        "accepted_at",
        "created_at",
        "updated_at"
      )
      SELECT DISTINCT
        "users"."id",
        NULL,
        TRUE,
        'active',
        COALESCE("users"."email_verified_at", now()),
        now(),
        now()
      FROM "users"
      INNER JOIN "user_roles" ON "user_roles"."user_id" = "users"."id"
      INNER JOIN "roles" ON "roles"."id" = "user_roles"."role_id"
      WHERE "roles"."name" IN ('admin', 'superadmin')
      ON CONFLICT ("user_id") DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "IDX_staff_profiles_onboarding_state";`,
    );
    await queryRunner.query(`DROP INDEX "IDX_staff_profiles_user_id";`);
    await queryRunner.query(`DROP TABLE "staff_profiles";`);
  }
}
