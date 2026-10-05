ALTER TABLE "user_roles"
  ADD COLUMN "started_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "expired_at" TIMESTAMP(6);

ALTER TABLE "user_roles"
  ADD CONSTRAINT "CHK_user_roles_validity"
  CHECK ("expired_at" IS NULL OR "expired_at" > "started_at");

CREATE INDEX "IDX_user_roles_validity" ON "user_roles"("started_at", "expired_at");
