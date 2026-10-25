-- Database objects that require review outside Prisma schema syntax.
-- Keep this file aligned with TypeORM migrations until the Prisma baseline is applied.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

ALTER TABLE "permissions"
  ADD CONSTRAINT "CHK_permissions_action"
  CHECK ("action" IN ('view', 'create', 'update', 'delete'));

ALTER TABLE "permissions"
  ADD CONSTRAINT "CHK_permissions_code"
  CHECK ("code" = "resource" || '.' || "action");

ALTER TABLE "user_profiles"
  ADD CONSTRAINT "CHK_user_profiles_onboarding_state"
  CHECK ("onboarding_state" IN ('waiting', 'active', 'inactive'));

-- Prisma can represent a normal btree index on deleted_at, but not the
-- partial predicate used by the current database.
CREATE INDEX "idx_product_categories_deleted_at"
  ON "product_categories" ("deleted_at")
  WHERE "deleted_at" IS NULL;

CREATE INDEX "idx_products_deleted_at"
  ON "products" ("deleted_at")
  WHERE "deleted_at" IS NULL;

-- Prisma cannot express this PostgreSQL GIN index on a JSONB column.
CREATE INDEX "idx_products_dosages"
  ON "products" USING gin ("dosages");

-- Product-category FK repair/audit. The intended final state is one nullable
-- FK with ON DELETE SET NULL, matching the API model and publication migration.
ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "products_category_id_fkey";
ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "fk_products_category";
ALTER TABLE "products"
  ADD CONSTRAINT "fk_products_category"
  FOREIGN KEY ("category_id")
  REFERENCES "product_categories"("id")
  ON DELETE SET NULL;

-- 20261025020000_public_read_indexes: partial / trigram indexes Prisma cannot
-- model. Keep them when reviewing generated migrations.
--   uq_news_slug_live (UNIQUE, partial)        idx_news_public_feed
--   idx_news_public_feed_by_category           idx_products_public_feed
--   idx_products_public_feed_by_category       idx_news_admin_list
--   idx_products_admin_list                    idx_news_title_trgm (gin_trgm_ops)
--   idx_products_name_trgm (gin_trgm_ops)
-- 20261025000000_lock_down_supabase_data_api: RLS + api_runtime_all policies.
-- 20261025030000_authz_epoch: CHECK ("id" = 1) on authz_state, function
-- bump_authz_epoch() and statement triggers on user_roles, roles,
-- role_permissions, user_profiles and users(token_version). Prisma does not
-- model triggers; never drop them in generated migrations.
