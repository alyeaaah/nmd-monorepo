import type { OpenProductListQuery, ProductDto } from "@repo/shared-schema";
import { prisma } from "../../../config/prisma";
import { Prisma } from "../../../generated/prisma/client";
import {
  parseCatalogId,
  toProductCategoryDto,
} from "../product-categories/product-categories.service";
import { toDosageFormSummaryDto } from "../dosage-forms/dosage-forms.service";

type StoredDosage = {
  id: string;
  label_title?: string | null;
  description?: string | null;
};

const openProductInclude = {
  category: true,
  dosageForm: true,
  images: true,
  warnings: true,
} satisfies Prisma.ProductInclude;

type OpenProductModel = Prisma.ProductGetPayload<{
  include: typeof openProductInclude;
}>;

function stringId(value: bigint | null | undefined) {
  return value === null || value === undefined ? null : value.toString();
}

function dosages(value: Prisma.JsonValue) {
  if (!Array.isArray(value)) return [];
  return (value as StoredDosage[]).map((dosage) => ({
    id: dosage.id,
    labelTitle: dosage.label_title ?? null,
    description: dosage.description ?? null,
  }));
}

export function toOpenProductDto(product: OpenProductModel): ProductDto {
  return {
    id: product.id.toString(),
    categoryId: stringId(product.categoryId),
    category: product.category ? toProductCategoryDto(product.category) : null,
    name: product.name,
    type: product.type,
    dosageFormId: product.dosageFormId,
    dosageForm: product.dosageForm
      ? toDosageFormSummaryDto(product.dosageForm)
      : null,
    isActive: product.isActive,
    publicationStatus: product.publicationStatus,
    publishedAt: product.publishedAt?.toISOString() ?? null,
    indication: product.indication,
    composition: product.composition,
    package: product.package,
    flavour: product.flavour,
    atcClassification: product.atcClassification,
    dosages: dosages(product.dosages),
    images: product.images
      .slice()
      .sort((left, right) => left.sortOrder - right.sortOrder)
      .map((image) => ({
        id: image.id.toString(),
        imageUrl: image.imageUrl,
        publicId: image.publicId,
        isPrimary: image.isPrimary,
        sortOrder: image.sortOrder,
        createdAt: image.createdAt.toISOString(),
      })),
    warnings: product.warnings
      .slice()
      .sort((left, right) => left.sortOrder - right.sortOrder)
      .map((warning) => ({
        id: warning.id.toString(),
        labelTitle: warning.labelTitle,
        status: warning.status,
        description: warning.description,
        sortOrder: warning.sortOrder,
        createdAt: warning.createdAt.toISOString(),
      })),
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
    deletedAt: null,
  };
}

export const openProductsService = {
  async findPage(query: OpenProductListQuery) {
    const where = {
      deletedAt: null,
      isActive: true,
      publicationStatus: "PUBLISHED",
      type: { in: query.type },
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: Prisma.QueryMode.insensitive } },
              // Indication/composition are stored URL-encoded rich text, so
              // match the encoded search term as well as the raw one (rows
              // saved as plain text before the editor change).
              ...[...new Set([query.q, encodeURIComponent(query.q)])].flatMap(
                (term) => [
                  {
                    indication: {
                      contains: term,
                      mode: Prisma.QueryMode.insensitive,
                    },
                  },
                  {
                    composition: {
                      contains: term,
                      mode: Prisma.QueryMode.insensitive,
                    },
                  },
                ],
              ),
            ],
          }
        : {}),
      ...(query.categoryId
        ? { categoryId: parseCatalogId(query.categoryId) }
        : {}),
    } satisfies Prisma.ProductWhereInput;

    const [products, total] = await prisma.$transaction([
      prisma.product.findMany({
        where,
        include: openProductInclude,
        orderBy: [
          { publishedAt: "desc" },
          { createdAt: "desc" },
          { id: "desc" },
        ],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.product.count({ where }),
    ]);

    return { products: products.map(toOpenProductDto), total };
  },
};
