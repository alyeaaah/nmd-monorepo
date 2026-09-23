import { MigrationInterface, QueryRunner } from "typeorm";

export class AddRoles1790105398941 implements MigrationInterface {
  name = "AddRoles1790105398941";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "roles" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "name" varchar(64) NOT NULL,
        "label" varchar(128) NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_roles_id" PRIMARY KEY ("id")
      );
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_roles_name" ON "roles" ("name");`);
    await queryRunner.query(`
      CREATE TABLE "user_roles" (
        "user_id" uuid NOT NULL,
        "role_id" uuid NOT NULL,
        CONSTRAINT "PK_user_roles" PRIMARY KEY ("user_id", "role_id"),
        CONSTRAINT "FK_user_roles_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_user_roles_role_id" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE
      );
    `);
    await queryRunner.query(`CREATE INDEX "IDX_user_roles_user_id" ON "user_roles" ("user_id");`);
    await queryRunner.query(`CREATE INDEX "IDX_user_roles_role_id" ON "user_roles" ("role_id");`);
    await queryRunner.query(`
      INSERT INTO "roles" ("name", "label")
      VALUES ('admin', 'Admin'), ('user', 'User');
    `);
    await queryRunner.query(`
      INSERT INTO "user_roles" ("user_id", "role_id")
      SELECT "users"."id", "roles"."id"
      FROM "users"
      CROSS JOIN "roles"
      WHERE "roles"."name" = 'user'
      ON CONFLICT DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_user_roles_role_id";`);
    await queryRunner.query(`DROP INDEX "IDX_user_roles_user_id";`);
    await queryRunner.query(`DROP TABLE "user_roles";`);
    await queryRunner.query(`DROP INDEX "IDX_roles_name";`);
    await queryRunner.query(`DROP TABLE "roles";`);
  }
}
