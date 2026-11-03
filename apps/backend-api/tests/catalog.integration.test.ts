import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { prisma } from "../src/config/prisma";

test(
  "Prisma catalog parity on disposable PostgreSQL",
  {
    skip:
      process.env.RBAC_TEST_DATABASE === "1"
        ? false
        : "Set RBAC_TEST_DATABASE=1 with a localhost database to run this suite.",
  },
  async (t) => {
    assert.ok(
      ["127.0.0.1", "localhost"].includes(
        new URL(process.env.DATABASE_URL ?? "").hostname,
      ),
    );
    assert.equal(process.env.RBAC_TEST_DATABASE, "1");
    await prisma.$connect();

    const suffix = randomUUID().slice(0, 8);
    const cleanupCategoryIds: bigint[] = [];
    const cleanupProductIds: bigint[] = [];
    const cleanupDosageFormIds: string[] = [];

    try {
      await t.test(
        "catalog tables, relations, enums and JSONB round-trip through Prisma",
        async () => {
          // Create a category (soft-delete column present, BigInt PK).
          const category = await prisma.productCategory.create({
            data: {
              name: `parity_cat_${suffix}`.slice(0, 48),
              description: "parity fixture",
              status: true,
            },
          });
          cleanupCategoryIds.push(category.id);
          assert.equal(typeof category.id, "bigint");
          assert.equal(category.deletedAt, null);

          const dosageForm = await prisma.dosageForm.create({
            data: { name: `parity_form_${suffix}` },
          });
          cleanupDosageFormIds.push(dosageForm.id);

          // Create a product with enum columns + JSONB dosages + child relations.
          const product = await prisma.product.create({
            data: {
              categoryId: category.id,
              name: `parity_product_${suffix}`,
              dosageFormId: dosageForm.id,
              publicationStatus: "DRAFT",
              dosages: [
                { id: randomUUID(), label_title: "Adult", description: null },
              ],
              images: {
                create: [
                  { imageUrl: "https://example.test/a.png", isPrimary: true },
                  { imageUrl: "https://example.test/b.png", sortOrder: 1 },
                ],
              },
              warnings: {
                create: [
                  {
                    labelTitle: "Consult",
                    status: "CONSULT_DOCTOR",
                    description: "See a doctor",
                  },
                ],
              },
            },
            include: { category: true, images: true, warnings: true },
          });
          cleanupProductIds.push(product.id);
          assert.equal(typeof product.id, "bigint");
          assert.equal(product.dosageFormId, dosageForm.id);
          assert.equal(product.publicationStatus, "DRAFT");
          assert.equal(Array.isArray(product.dosages), true);
          assert.equal((product.dosages as Array<Record<string, unknown>>)[0].label_title, "Adult");
          assert.equal(
            (product.dosages as Array<Record<string, unknown>>)[0].description,
            null,
          );
          assert.equal(typeof (product.dosages as Array<Record<string, unknown>>)[0].id, "string");
          assert.equal(product.category?.id, category.id);
          assert.equal(product.images.length, 2);
          assert.equal(
            product.images.filter((image) => image.isPrimary).length,
            1,
          );
          assert.equal(product.warnings.length, 1);
          assert.equal(product.warnings[0].status, "CONSULT_DOCTOR");

          // Relations survive a reload with the shared include shape.
          const reloaded = await prisma.product.findUniqueOrThrow({
            where: { id: product.id },
            include: { category: true, images: true, warnings: true },
          });
          assert.equal(reloaded.images.length, 2);
          assert.equal(reloaded.warnings[0].status, "CONSULT_DOCTOR");

          // OnDelete SetNull: removing the category leaves the product orphaned, not deleted.
          await prisma.productCategory.delete({ where: { id: category.id } });
          const orphaned = await prisma.product.findUniqueOrThrow({
            where: { id: product.id },
          });
          assert.equal(orphaned.categoryId, null);

          // OnDelete Cascade: deleting the product removes images/warnings.
          await prisma.product.delete({ where: { id: product.id } });
          assert.equal(
            await prisma.productImage.count({ where: { productId: product.id } }),
            0,
          );
          assert.equal(
            await prisma.productWarning.count({
              where: { productId: product.id },
            }),
            0,
          );
        },
      );

      await t.test(
        "database rejects invalid enums, JSONB shape and foreign keys",
        async () => {
          // Unknown dosage form (fk_products_dosage_form).
          await assert.rejects(() =>
            prisma.product.create({
              data: {
                name: "bad_dosage_form",
                dosageFormId: "00000000-0000-4000-8000-000000000000",
              },
            }),
          );

          // Invalid publication_status_enum value.
          await assert.rejects(() =>
            prisma.product.create({
              data: {
                name: "bad_publication",
                publicationStatus: "ARCHIVED" as never,
              },
            }),
          );

          // Invalid warning_status_enum value (warning_status_enum has no such member).
          const warnProduct = await prisma.product.create({
            data: { name: `bad_warning_${suffix}` },
          });
          cleanupProductIds.push(warnProduct.id);
          await assert.rejects(() =>
            prisma.productWarning.create({
              data: {
                productId: warnProduct.id,
                labelTitle: "Bad",
                status: "UNKNOWN_STATUS" as never,
              },
            }),
          );

          // Invalid FK: product.categoryId references a non-existent category.
          await assert.rejects(() =>
            prisma.product.create({
              data: {
                name: "bad_category_fk",
                categoryId: 999999999999999n,
              },
            }),
          );

          // role_permissions.permission_code FK is Restrict: unknown code rejected.
          const role = await prisma.role.create({
            data: { name: `fk_role_${suffix}`, label: "FK Fixture" },
          });
          await assert.rejects(() =>
            prisma.rolePermission.create({
              data: { roleId: role.id, permissionCode: "unknown.view" },
            }),
          );
          await prisma.role.delete({ where: { id: role.id } });
        },
      );

      await t.test(
        "soft-delete excludes records from active scopes but preserves rows",
        async () => {
          const category = await prisma.productCategory.create({
            data: { name: `soft_cat_${suffix}`.slice(0, 48) },
          });
          cleanupCategoryIds.push(category.id);

          const product = await prisma.product.create({
            data: { name: `soft_product_${suffix}`, categoryId: category.id },
          });
          cleanupProductIds.push(product.id);

          // Soft-delete the product: row remains, deletedAt set.
          await prisma.product.update({
            where: { id: product.id },
            data: { deletedAt: new Date() },
          });
          const deleted = await prisma.product.findUnique({
            where: { id: product.id },
          });
          assert.ok(deleted?.deletedAt instanceof Date);

          // Active scope filters out soft-deleted rows.
          const active = await prisma.product.findMany({
            where: { deletedAt: null },
          });
          assert.equal(
            active.some((item) => item.id === product.id),
            false,
          );
        },
      );

      await t.test(
        "transaction rollback preserves prior state on a mid-transaction failure",
        async () => {
          const category = await prisma.productCategory.create({
            data: { name: `tx_cat_${suffix}`.slice(0, 48) },
          });
          cleanupCategoryIds.push(category.id);

          const before = await prisma.product.count();
          await assert.rejects(() =>
            prisma.$transaction(async (tx) => {
              await tx.product.create({
                data: { name: `tx_product_${suffix}`, categoryId: category.id },
              });
              // This insert violates the permission FK (Restrict) and must abort.
              await tx.$executeRaw`
                INSERT INTO role_permissions (role_id, permission_code)
                VALUES (${randomUUID()}::uuid, ${"does_not_exist.view"})
              `;
            }),
          );

          // The product inserted inside the aborted transaction must not persist.
          assert.equal(await prisma.product.count(), before);
          const leftover = await prisma.product.findFirst({
            where: { name: `tx_product_${suffix}` },
          });
          assert.equal(leftover, null);
        },
      );
    } finally {
      await prisma.productImage.deleteMany({
        where: { productId: { in: cleanupProductIds } },
      });
      await prisma.productWarning.deleteMany({
        where: { productId: { in: cleanupProductIds } },
      });
      await prisma.product.deleteMany({
        where: { id: { in: cleanupProductIds } },
      });
      await prisma.productCategory.deleteMany({
        where: { id: { in: cleanupCategoryIds } },
      });
      await prisma.dosageForm.deleteMany({
        where: { id: { in: cleanupDosageFormIds } },
      });
      await prisma.$disconnect();
    }
  },
);
