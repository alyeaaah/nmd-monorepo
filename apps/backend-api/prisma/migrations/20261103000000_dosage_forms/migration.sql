-- Dosage forms become admin-managed rows instead of the tablet/syrup enum.
CREATE TABLE "dosage_forms" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(100) NOT NULL,
    -- Nullable only for the two forms seeded below; the API requires an icon.
    "icon_url" TEXT,
    "icon_public_id" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),
    CONSTRAINT "dosage_forms_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "idx_dosage_forms_deleted_at" ON "dosage_forms"("deleted_at");
-- A name can be reused once the old row is soft-deleted.
CREATE UNIQUE INDEX "uq_dosage_forms_name_active"
    ON "dosage_forms" (lower("name"))
    WHERE "deleted_at" IS NULL;

-- Seed the former enum values so existing products keep their dosage form.
INSERT INTO "dosage_forms" ("name") VALUES ('Tablet'), ('Syrup');

ALTER TABLE "products" ADD COLUMN "dosage_form_id" UUID;

UPDATE "products" AS p
SET "dosage_form_id" = d."id"
FROM "dosage_forms" AS d
WHERE p."dosage_form" IS NOT NULL
  AND d."deleted_at" IS NULL
  AND lower(d."name") = p."dosage_form"::text;

ALTER TABLE "products"
    ADD CONSTRAINT "fk_products_dosage_form"
    FOREIGN KEY ("dosage_form_id") REFERENCES "dosage_forms"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "idx_products_dosage_form" ON "products"("dosage_form_id");

ALTER TABLE "products" DROP COLUMN "dosage_form";
DROP TYPE "dosage_form_enum";
