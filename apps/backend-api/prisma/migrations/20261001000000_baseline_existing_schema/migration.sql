-- Prisma baseline for the reconciled TypeORM/Supabase schema.
-- Existing populated databases must NOT execute this migration. Mark it applied
-- after backup and drift verification:
--   pnpm --filter backend-api prisma:migrate:resolve:baseline

CREATE SCHEMA IF NOT EXISTS "public";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE "dosage_form_enum" AS ENUM ('tablet', 'syrup');
CREATE TYPE "publication_status_enum" AS ENUM ('DRAFT', 'PUBLISHED');
CREATE TYPE "warning_status_enum" AS ENUM ('CONSULT_DOCTOR', 'NOT_RECOMMENDED');

CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(255) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "avatarUrl" VARCHAR(512),
    "passwordHash" VARCHAR(255),
    "authProvider" VARCHAR(32) NOT NULL DEFAULT 'credentials',
    "googleId" VARCHAR(255),
    "passwordResetTokenHash" VARCHAR(255),
    "passwordResetExpiresAt" TIMESTAMP(6),
    "emailVerifiedAt" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "roles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(64) NOT NULL,
    "label" VARCHAR(128) NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "permissions" (
    "code" VARCHAR(100) NOT NULL,
    "resource" VARCHAR(64) NOT NULL,
    "action" VARCHAR(16) NOT NULL,
    CONSTRAINT "permissions_pkey" PRIMARY KEY ("code"),
    CONSTRAINT "CHK_permissions_action" CHECK ("action" IN ('view', 'create', 'update', 'delete')),
    CONSTRAINT "CHK_permissions_code" CHECK ("code" = "resource" || '.' || "action")
);

CREATE TABLE "staff_profiles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "phone" VARCHAR(32),
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "onboarding_state" VARCHAR(16) NOT NULL DEFAULT 'waiting',
    "invited_at" TIMESTAMP(6),
    "invitation_token_hash" VARCHAR(64),
    "invitation_expires_at" TIMESTAMP(6),
    "invitation_consumed_at" TIMESTAMP(6),
    "accepted_at" TIMESTAMP(6),
    "disabled_at" TIMESTAMP(6),
    "removed_at" TIMESTAMP(6),
    "removal_reason" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "staff_profiles_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CHK_staff_profiles_onboarding_state" CHECK ("onboarding_state" IN ('waiting', 'active', 'inactive'))
);

CREATE TABLE "user_roles" (
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    CONSTRAINT "PK_user_roles" PRIMARY KEY ("user_id","role_id")
);

CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_code" VARCHAR(100) NOT NULL,
    CONSTRAINT "PK_role_permissions" PRIMARY KEY ("role_id","permission_code")
);

CREATE TABLE "product_categories" (
    "id" BIGSERIAL NOT NULL,
    "name" VARCHAR(48) NOT NULL,
    "description" TEXT,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),
    CONSTRAINT "product_categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "products" (
    "id" BIGSERIAL NOT NULL,
    "category_id" BIGINT,
    "name" VARCHAR(255) NOT NULL,
    "dosage_form" "dosage_form_enum",
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "publication_status" "publication_status_enum" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "indication" TEXT,
    "composition" TEXT,
    "package" VARCHAR(255),
    "flavour" VARCHAR(100),
    "atc_classification" VARCHAR(50),
    "dosages" JSONB NOT NULL DEFAULT '[]'::jsonb,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),
    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "product_images" (
    "id" BIGSERIAL NOT NULL,
    "product_id" BIGINT NOT NULL,
    "image_url" TEXT,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "product_images_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "product_warnings" (
    "id" BIGSERIAL NOT NULL,
    "product_id" BIGINT NOT NULL,
    "label_title" VARCHAR(100),
    "status" "warning_status_enum",
    "description" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "product_warnings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "IDX_users_email" ON "users"("email");
CREATE UNIQUE INDEX "IDX_users_google_id" ON "users"("googleId") WHERE "googleId" IS NOT NULL;
CREATE UNIQUE INDEX "IDX_roles_name" ON "roles"("name");
CREATE UNIQUE INDEX "UQ_permissions_resource_action" ON "permissions"("resource", "action");
CREATE UNIQUE INDEX "UQ_staff_profiles_user_id" ON "staff_profiles"("user_id");
CREATE INDEX "IDX_staff_profiles_user_id" ON "staff_profiles"("user_id");
CREATE INDEX "IDX_staff_profiles_onboarding_state" ON "staff_profiles"("onboarding_state");
CREATE INDEX "IDX_staff_profiles_invitation_token_hash" ON "staff_profiles"("invitation_token_hash");
CREATE INDEX "IDX_user_roles_user_id" ON "user_roles"("user_id");
CREATE INDEX "IDX_user_roles_role_id" ON "user_roles"("role_id");
CREATE INDEX "IDX_role_permissions_permission_code" ON "role_permissions"("permission_code");
CREATE INDEX "idx_product_categories_deleted_at" ON "product_categories"("deleted_at") WHERE "deleted_at" IS NULL;
CREATE INDEX "idx_products_category" ON "products"("category_id");
CREATE INDEX "idx_products_deleted_at" ON "products"("deleted_at") WHERE "deleted_at" IS NULL;
CREATE INDEX "idx_products_dosages" ON "products" USING gin ("dosages");
CREATE INDEX "idx_products_publication_status" ON "products"("publication_status");
CREATE INDEX "idx_product_images_product" ON "product_images"("product_id");
CREATE INDEX "idx_product_warnings_product" ON "product_warnings"("product_id");

ALTER TABLE "staff_profiles" ADD CONSTRAINT "FK_staff_profiles_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_roles" ADD CONSTRAINT "FK_user_roles_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_roles" ADD CONSTRAINT "FK_user_roles_role_id" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "role_permissions" ADD CONSTRAINT "FK_role_permissions_role_id" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "role_permissions" ADD CONSTRAINT "FK_role_permissions_permission_code" FOREIGN KEY ("permission_code") REFERENCES "permissions"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "products" ADD CONSTRAINT "fk_products_category" FOREIGN KEY ("category_id") REFERENCES "product_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_warnings" ADD CONSTRAINT "product_warnings_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
