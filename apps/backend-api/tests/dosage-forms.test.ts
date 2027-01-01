import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.JWT_SECRET ??= "dosage-forms-test-secret";
process.env.CLOUDINARY_URL ??= "cloudinary://test:test@test";

const now = new Date("2026-11-03T00:00:00.000Z");
const row = (id: string, name: string, deletedAt: Date | null = null) => ({
  id,
  name,
  iconUrl: `https://res.cloudinary.com/c/${name}.png`,
  iconPublicId: null,
  createdAt: now,
  updatedAt: now,
  deletedAt,
});

test("dosage forms list A-Z, reject duplicates, and refuse deleting a form in use", async (t) => {
  const { prisma } = await import("../src/config/prisma");
  const { dosageFormsService, toDosageFormDto, DosageFormServiceError } =
    await import("../src/modules/v1/dosage-forms/dosage-forms.service");
  const { createDosageFormRequestSchema } = await import("@repo/shared-schema");

  const original = {
    findMany: prisma.dosageForm.findMany,
    findFirst: prisma.dosageForm.findFirst,
    create: prisma.dosageForm.create,
    transaction: prisma.$transaction,
  };
  t.after(() => {
    prisma.dosageForm.findMany = original.findMany;
    prisma.dosageForm.findFirst = original.findFirst;
    prisma.dosageForm.create = original.create;
    prisma.$transaction = original.transaction;
  });

  await t.test("list only asks for live rows and sorts case-insensitively", async () => {
    let where: unknown;
    prisma.dosageForm.findMany = (async (args: { where: unknown }) => {
      where = args.where;
      return [row("3", "syrup"), row("1", "Capsule"), row("2", "Tablet")];
    }) as never;
    const names = (await dosageFormsService.list()).map((form) => form.name);
    assert.deepEqual(where, { deletedAt: null });
    assert.deepEqual(names, ["Capsule", "syrup", "Tablet"]);
  });

  await t.test("create trims the name and rejects a live duplicate", async () => {
    let created: { name: string } | undefined;
    prisma.$transaction = (async (callback: (client: unknown) => unknown) => callback({
      $queryRaw: async () => [{ showProducts: true }],
      dosageForm: prisma.dosageForm,
    })) as never;
    prisma.dosageForm.findFirst = (async () => null) as never;
    prisma.dosageForm.create = (async (args: { data: { name: string } }) => {
      created = args.data;
      return row("4", args.data.name);
    }) as never;
    const form = await dosageFormsService.create({
      name: "  Capsule ",
      iconUrl: "https://res.cloudinary.com/c/capsule.png",
    });
    assert.equal(created?.name, "Capsule");
    assert.equal(toDosageFormDto(form).name, "Capsule");

    prisma.dosageForm.findFirst = (async () => ({ id: "1" })) as never;
    await assert.rejects(
      dosageFormsService.create({
        name: "capsule",
        iconUrl: "https://res.cloudinary.com/c/capsule.png",
      }),
      (error: unknown) =>
        error instanceof DosageFormServiceError && error.status === 409,
    );
  });

  await t.test("create requires a name and an icon URL", () => {
    assert.equal(
      createDosageFormRequestSchema.safeParse({ name: "Capsule" }).success,
      false,
    );
    assert.equal(
      createDosageFormRequestSchema.safeParse({
        name: " ",
        iconUrl: "https://res.cloudinary.com/c/capsule.png",
      }).success,
      false,
    );
  });

  await t.test("delete is refused while a live product uses the form", async () => {
    let updated = false;
    const tx = (count: number) => ({
      $queryRaw: async () => [{ showProducts: true }],
      product: { count: async () => count },
      dosageForm: {
        updateMany: async () => {
          updated = true;
          return { count: 1 };
        },
        findUniqueOrThrow: async () => row("2", "Tablet", now),
      },
    });

    prisma.$transaction = (async (callback: (client: unknown) => unknown) =>
      callback(tx(2))) as never;
    await assert.rejects(
      dosageFormsService.softDelete(row("2", "Tablet")),
      (error: unknown) =>
        error instanceof DosageFormServiceError &&
        error.status === 409 &&
        /used by 2 products/.test(error.message),
    );
    assert.equal(updated, false);

    prisma.$transaction = (async (callback: (client: unknown) => unknown) =>
      callback(tx(0))) as never;
    const deleted = await dosageFormsService.softDelete(row("2", "Tablet"));
    assert.equal(updated, true);
    assert.ok(deleted.deletedAt);
  });
});
