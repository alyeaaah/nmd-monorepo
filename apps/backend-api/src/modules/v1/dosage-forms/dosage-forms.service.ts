import { assertCatalogWritable } from "../catalog-settings/catalog-availability";
import type {
  CreateDosageFormRequest,
  DosageFormDto,
  DosageFormSummaryDto,
} from "@repo/shared-schema";
import { prisma } from "../../../config/prisma";
import { runInTransaction } from "../../../config/transaction";
import { Prisma } from "../../../generated/prisma/client";

export type DosageFormModel = Prisma.DosageFormGetPayload<object>;

export class DosageFormServiceError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const DUPLICATE_NAME = "A dosage form with this name already exists";

export function toDosageFormSummaryDto(
  dosageForm: Pick<DosageFormModel, "id" | "name" | "iconUrl">,
): DosageFormSummaryDto {
  return {
    id: dosageForm.id,
    name: dosageForm.name,
    iconUrl: dosageForm.iconUrl ?? null,
  };
}

export function toDosageFormDto(dosageForm: DosageFormModel): DosageFormDto {
  return {
    ...toDosageFormSummaryDto(dosageForm),
    iconPublicId: dosageForm.iconPublicId ?? null,
    createdAt: dosageForm.createdAt.toISOString(),
    updatedAt: dosageForm.updatedAt.toISOString(),
  };
}

function isUniqueViolation(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export const dosageFormsService = {
  /** Every live dosage form, A-Z (case-insensitive). The list is short. */
  async list(): Promise<DosageFormModel[]> {
    const rows = await prisma.dosageForm.findMany({
      where: { deletedAt: null },
    });
    return rows.sort((a, b) =>
      a.name.localeCompare(b.name, "en", { sensitivity: "base" }),
    );
  },

  findById(id: string): Promise<DosageFormModel | null> {
    return prisma.dosageForm.findFirst({ where: { id, deletedAt: null } });
  },

  async create(input: CreateDosageFormRequest): Promise<DosageFormModel> {
    return runInTransaction(async tx => {
      await assertCatalogWritable(tx);
      const name = input.name.trim();
      const existing = await tx.dosageForm.findFirst({
        where: {
          deletedAt: null,
          name: { equals: name, mode: Prisma.QueryMode.insensitive },
        },
        select: { id: true },
      });
      if (existing) throw new DosageFormServiceError(409, DUPLICATE_NAME);

      try {
        return await tx.dosageForm.create({
          data: {
            name,
            iconUrl: input.iconUrl,
            iconPublicId: input.iconPublicId ?? null,
          },
        });
      } catch (error) {
        // uq_dosage_forms_name_active catches a concurrent create.
        if (isUniqueViolation(error)) {
          throw new DosageFormServiceError(409, DUPLICATE_NAME);
        }
        throw error;
      }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  },

  /** Soft delete; refused while a live product still uses the form. */
  async softDelete(dosageForm: DosageFormModel): Promise<DosageFormModel> {
    return runInTransaction(
      async (tx) => {
        await assertCatalogWritable(tx);
        const liveProductCount = await tx.product.count({
          where: { dosageFormId: dosageForm.id, deletedAt: null },
        });
        if (liveProductCount > 0) {
          throw new DosageFormServiceError(
            409,
            `This dosage form is used by ${liveProductCount} product${
              liveProductCount === 1 ? "" : "s"
            } and cannot be deleted`,
          );
        }

        const now = new Date();
        const result = await tx.dosageForm.updateMany({
          where: { id: dosageForm.id, deletedAt: null },
          data: { deletedAt: now, updatedAt: now },
        });
        if (result.count !== 1) {
          throw new DosageFormServiceError(404, "Dosage form not found");
        }
        return tx.dosageForm.findUniqueOrThrow({ where: { id: dosageForm.id } });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },
};
