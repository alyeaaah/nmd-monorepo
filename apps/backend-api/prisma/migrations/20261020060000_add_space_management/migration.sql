CREATE TYPE "space_access_type_enum" AS ENUM ('OPEN', 'REQUEST_TO_JOIN', 'INVITATION_ONLY');
CREATE TYPE "space_status_enum" AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE "space_membership_source_enum" AS ENUM ('OPEN_JOIN', 'JOIN_REQUEST', 'INVITATION');
CREATE TYPE "space_membership_status_enum" AS ENUM ('PENDING', 'INVITED', 'ACTIVE', 'REJECTED', 'REMOVED');

CREATE TABLE "spaces" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(160) NOT NULL,
  "slug" VARCHAR(180) NOT NULL,
  "description" TEXT NOT NULL,
  "thumbnail_url" TEXT NOT NULL,
  "thumbnail_public_id" VARCHAR(255),
  "access_type" "space_access_type_enum" NOT NULL,
  "status" "space_status_enum" NOT NULL DEFAULT 'ACTIVE',
  "created_by" UUID,
  "updated_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "spaces_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fk_spaces_created_by" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL,
  CONSTRAINT "fk_spaces_updated_by" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL
);

CREATE UNIQUE INDEX "uq_spaces_slug" ON "spaces"("slug");
CREATE INDEX "idx_spaces_status" ON "spaces"("status");
CREATE INDEX "idx_spaces_access_type" ON "spaces"("access_type");
CREATE INDEX "idx_spaces_deleted_at" ON "spaces"("deleted_at");
CREATE INDEX "idx_spaces_created_at" ON "spaces"("created_at");

CREATE TABLE "space_memberships" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "space_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "source" "space_membership_source_enum" NOT NULL,
  "status" "space_membership_status_enum" NOT NULL,
  "requested_at" TIMESTAMPTZ(6),
  "invited_at" TIMESTAMPTZ(6),
  "invited_by" UUID,
  "joined_at" TIMESTAMPTZ(6),
  "reviewed_at" TIMESTAMPTZ(6),
  "reviewed_by" UUID,
  "rejection_reason" TEXT,
  "removed_at" TIMESTAMPTZ(6),
  "removed_by" UUID,
  "removal_reason" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "space_memberships_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fk_space_memberships_space" FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON DELETE CASCADE,
  CONSTRAINT "fk_space_memberships_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "fk_space_memberships_invited_by" FOREIGN KEY ("invited_by") REFERENCES "users"("id") ON DELETE SET NULL,
  CONSTRAINT "fk_space_memberships_reviewed_by" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL,
  CONSTRAINT "fk_space_memberships_removed_by" FOREIGN KEY ("removed_by") REFERENCES "users"("id") ON DELETE SET NULL
);

CREATE UNIQUE INDEX "uq_space_memberships_space_user" ON "space_memberships"("space_id", "user_id");
CREATE INDEX "idx_space_memberships_space_status" ON "space_memberships"("space_id", "status");
CREATE INDEX "idx_space_memberships_user_status" ON "space_memberships"("user_id", "status");
CREATE INDEX "idx_space_memberships_invited_by" ON "space_memberships"("invited_by");
CREATE INDEX "idx_space_memberships_reviewed_by" ON "space_memberships"("reviewed_by");
CREATE INDEX "idx_space_memberships_removed_by" ON "space_memberships"("removed_by");

INSERT INTO "permissions" ("code", "resource", "action") VALUES
  ('space_management.view', 'space_management', 'view'),
  ('space_management.create', 'space_management', 'create'),
  ('space_management.update', 'space_management', 'update'),
  ('space_management.delete', 'space_management', 'delete'),
  ('space_members.view', 'space_members', 'view'),
  ('space_members.update', 'space_members', 'update')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT r."id", p."code"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."name" IN ('admin', 'superadmin')
  AND p."code" IN (
    'space_management.view', 'space_management.create',
    'space_management.update', 'space_management.delete',
    'space_members.view', 'space_members.update'
  )
ON CONFLICT ("role_id", "permission_code") DO NOTHING;
