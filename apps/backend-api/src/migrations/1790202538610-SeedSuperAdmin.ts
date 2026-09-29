import { MigrationInterface, QueryRunner } from "typeorm";

const seededRoleId = "7b6a2483-fb7a-4e2a-b3c9-78e4a5d99e57";
const seededDescription = "Full access to internal dashboard modules (seeded role).";

export class SeedSuperAdmin1790202538610 implements MigrationInterface {
  name = "SeedSuperAdmin1790202538610";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const inserted: { id: string }[] = await queryRunner.query(
      `
        INSERT INTO "roles" ("id", "name", "label", "description", "is_active", "is_system")
        VALUES ($1, 'superadmin', 'Super Admin', $2, TRUE, TRUE)
        ON CONFLICT ("name") DO NOTHING
        RETURNING "id";
      `,
      [seededRoleId, seededDescription]
    );

    if (inserted.length === 0) return;

    await queryRunner.query(
      `
        INSERT INTO "role_permissions" ("role_id", "permission_code")
        SELECT $1, "code" FROM "permissions"
        ON CONFLICT ("role_id", "permission_code") DO NOTHING;
      `,
      [inserted[0].id]
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `
        DELETE FROM "roles" AS "role"
        WHERE "role"."id" = $1
          AND "role"."name" = 'superadmin'
          AND "role"."description" = $2
          AND "role"."is_system" = TRUE
          AND NOT EXISTS (
            SELECT 1 FROM "user_roles" WHERE "role_id" = "role"."id"
          );
      `,
      [seededRoleId, seededDescription]
    );
  }
}
