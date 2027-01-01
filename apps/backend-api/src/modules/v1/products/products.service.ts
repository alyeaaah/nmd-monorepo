import { assertCatalogWritable } from "../catalog-settings/catalog-availability";
import { runInTransaction } from "../../../config/transaction";
import crypto from "node:crypto";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import { sanitizeStoredRichText } from "../../../lib/rich-text";
import type {
  CreateProductRequest,
  ProductDto,
  ProductListItemDto,
  ProductListQuery,
  PublicProductDto,
  PublicProductListItemDto,
  PublishProductRequest,
  UpdateProductRequest,
} from "@repo/shared-schema";
import {
  catalogId,
  lockCategoryForUpdate,
  parseCatalogId,
  toProductCategoryDto,
  toProductCategoryOptionDto,
} from "../product-categories/product-categories.service";
import { toDosageFormSummaryDto } from "../dosage-forms/dosage-forms.service";
import { publicCatalogScope } from "./public-catalog-scope";
import { isSafeProductImageUrl } from "../media/product-image-receipt";
import { sanitizeGeneralDescription } from "./general-product-description";

type ProductDosage = {
  id: string;
  label_title?: string | null;
  description?: string | null;
};

const productInclude = {
  category: true,
  dosageForm: true,
  images: true,
  warnings: true,
} satisfies Prisma.ProductInclude;

export type ProductModel = Prisma.ProductGetPayload<{
  include: typeof productInclude;
}>;

// List views render one thumbnail: fetch only the primary (or first) image and
// none of the warnings / long-text clinical fields.
const productListSelect = {
  id: true,
  categoryId: true,
  name: true,
  type: true,
  catalogEligible: true,
  dosageFormId: true,
  dosageForm: { select: { id: true, name: true, iconUrl: true } },
  publicationStatus: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  category: { select: { id: true, name: true, status: true } },
  images: {
    select: { imageUrl: true, isPrimary: true, sortOrder: true },
    orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }, { id: "asc" }],
    take: 1,
  },
} satisfies Prisma.ProductSelect;

export type ProductListRow = Prisma.ProductGetPayload<{
  select: typeof productListSelect;
}>;

const DEFAULT_PRODUCT_LIST_QUERY: ProductListQuery = {
  page: 1,
  pageSize: 20,
  type: ["internal"],
};

export class ProductServiceError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function normalizeDosages(
  dosages?: CreateProductRequest["dosages"],
): ProductDosage[] {
  return (dosages ?? []).map((dosage) => ({
    id: dosage.id ?? crypto.randomUUID(),
    label_title: dosage.labelTitle ?? null,
    description: dosage.description ?? null,
  }));
}

function productId(id: bigint | number | string | null | undefined) {
  return catalogId(id);
}

function categoryId(id: string | null | undefined) {
  return id ? parseCatalogId(id) : null;
}

function toDosages(value: Prisma.JsonValue): ProductDosage[] {
  return Array.isArray(value) ? (value as ProductDosage[]) : [];
}

function toDosageDto(dosage: ProductDosage) {
  return {
    id: dosage.id,
    labelTitle: dosage.label_title ?? null,
    description: dosage.description ?? null,
  };
}

function imageCreateManyData(
  productIdValue: bigint,
  images?: CreateProductRequest["images"],
) {
  return (images ?? []).map((image) => ({
    productId: productIdValue,
    imageUrl: image.imageUrl ?? null,
    publicId: image.publicId ?? null,
    isPrimary: image.isPrimary ?? false,
    sortOrder: image.sortOrder ?? 0,
  }));
}

function warningCreateManyData(
  productIdValue: bigint,
  warnings?: CreateProductRequest["warnings"],
) {
  return (warnings ?? []).map((warning) => ({
    productId: productIdValue,
    labelTitle: warning.labelTitle ?? null,
    status: warning.status ?? null,
    description: warning.description ?? null,
    sortOrder: warning.sortOrder ?? 0,
  }));
}

function assertSinglePrimaryImage(images?: CreateProductRequest["images"]) {
  const primaries = (images ?? []).filter((image) => image.isPrimary);
  if (primaries.length > 1) {
    throw new ProductServiceError(400, "Only one image can be primary");
  }
}

async function assertCategoryAssignable(
  tx: Prisma.TransactionClient,
  categoryIdValue: string | null | undefined,
) {
  if (!categoryIdValue) return null;

  const category = await lockCategoryForUpdate(tx, categoryIdValue);
  if (!category || !category.status) {
    throw new ProductServiceError(400, "Product category not found");
  }

  return category;
}

/** A product may only point at a live (not deleted) dosage form. */
async function assertDosageFormAssignable(
  tx: Prisma.TransactionClient,
  dosageFormIdValue: string | null | undefined,
) {
  if (!dosageFormIdValue) return;
  const dosageForm = await tx.dosageForm.findFirst({
    where: { id: dosageFormIdValue, deletedAt: null },
    select: { id: true },
  });
  if (!dosageForm) throw new ProductServiceError(400, "Dosage form not found");
}

function expectedDate(expectedUpdatedAt?: string) {
  if (!expectedUpdatedAt) return null;
  const date = new Date(expectedUpdatedAt);
  if (Number.isNaN(date.getTime())) {
    throw new ProductServiceError(400, "Invalid expectedUpdatedAt");
  }
  return date;
}

async function reloadProduct(
  id: bigint,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
) {
  return tx.product.findUniqueOrThrow({
    where: { id },
    include: productInclude,
  });
}

export function toProductDto(product: ProductModel): ProductDto {
  return {
    id: productId(product.id) ?? "",
    categoryId: productId(product.categoryId),
    category: product.category ? toProductCategoryDto(product.category) : null,
    name: product.name,
    type: product.type,
    dosageFormId: product.dosageFormId ?? null,
    dosageForm: product.dosageForm
      ? toDosageFormSummaryDto(product.dosageForm)
      : null,
    isActive: product.isActive,
    publicationStatus: product.publicationStatus,
    publishedAt: product.publishedAt?.toISOString() ?? null,
    description: product.description ?? null,
    catalogEligible: product.catalogEligible ?? false,
    indication: product.indication ?? null,
    composition: product.composition ?? null,
    package: product.package ?? null,
    flavour: product.flavour ?? null,
    atcClassification: product.atcClassification ?? null,
    dosages: toDosages(product.dosages).map(toDosageDto),
    images: product.images
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((image) => ({
        id: productId(image.id) ?? "",
        imageUrl: image.imageUrl ?? null,
        publicId: image.publicId ?? null,
        isPrimary: image.isPrimary,
        sortOrder: image.sortOrder,
        createdAt: image.createdAt.toISOString(),
      })),
    warnings: product.warnings
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((warning) => ({
        id: productId(warning.id) ?? "",
        labelTitle: warning.labelTitle ?? null,
        status: warning.status ?? null,
        description: warning.description ?? null,
        sortOrder: warning.sortOrder,
        createdAt: warning.createdAt.toISOString(),
      })),
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
    deletedAt: product.deletedAt?.toISOString() ?? null,
  };
}

function primaryImageUrl(
  product: Pick<ProductListRow, "images">,
): string | null {
  const images = product.images.slice().sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    return a.sortOrder - b.sortOrder;
  });
  return images[0]?.imageUrl ?? null;
}

export function toProductListItemDto(
  product: ProductListRow,
): ProductListItemDto {
  return {
    id: productId(product.id) ?? "",
    categoryId: productId(product.categoryId),
    category: product.category
      ? toProductCategoryOptionDto(product.category)
      : null,
    name: product.name,
    type: product.type,
    dosageFormId: product.dosageFormId ?? null,
    dosageForm: product.dosageForm
      ? toDosageFormSummaryDto(product.dosageForm)
      : null,
    publicationStatus: product.publicationStatus,
    isActive: product.isActive,
    catalogEligible: product.catalogEligible ?? false,
    primaryImageUrl: primaryImageUrl(product),
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
    deletedAt: product.deletedAt?.toISOString() ?? null,
  };
}

/** Construct a public allowlist, never spread the broad clinical DTO. */
export function toPublicProductDto(product: ProductModel): PublicProductDto {
  const images = product.images.filter((image): image is typeof image & { imageUrl: string } =>
    !!image.imageUrl && isSafeProductImageUrl(image.imageUrl))
    .sort((a,b)=>Number(b.isPrimary)-Number(a.isPrimary)||a.sortOrder-b.sortOrder)
    .map(({imageUrl,isPrimary,sortOrder})=>({imageUrl,isPrimary,sortOrder}));
  return {
    id: product.id.toString(),
    name: product.name,
    categoryId: productId(product.categoryId),
    category: product.category ? {id:product.category.id.toString(),name:product.category.name} : null,
    description: sanitizeGeneralDescription(product.description),
    primaryImageUrl: images[0]?.imageUrl ?? null,
    images,
  };
}

export function toPublicProductListItemDto(product: ProductListRow): PublicProductListItemDto {
  const url=primaryImageUrl(product);
  return {
    id:product.id.toString(),name:product.name,categoryId:productId(product.categoryId),
    category:product.category ? {id:product.category.id.toString(),name:product.category.name} : null,
    primaryImageUrl:url&&isSafeProductImageUrl(url)?url:null,
  };
}

function productWhere(query: ProductListQuery) {
  return {
    deletedAt: null,
    type: { in: query.type },
    ...(query.q
      ? { name: { contains: query.q, mode: Prisma.QueryMode.insensitive } }
      : {}),
    ...(query.categoryId !== undefined
      ? { categoryId: categoryId(query.categoryId) }
      : {}),
    ...(query.publicationStatus !== undefined
      ? { publicationStatus: query.publicationStatus }
      : {}),
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(query.createdFrom
      ? { createdAt: { gte: new Date(query.createdFrom) } }
      : {}),
  } satisfies Prisma.ProductWhereInput;
}

function publicProductWhere(query: ProductListQuery) {
  return {
    ...productWhere(query),
    ...publicCatalogScope,
  } satisfies Prisma.ProductWhereInput;
}

function productData(input: UpdateProductRequest | CreateProductRequest) {
  return {
    ...(input.categoryId !== undefined
      ? { categoryId: categoryId(input.categoryId) }
      : {}),
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.type !== undefined ? { type: input.type } : {}),
    ...(input.dosageFormId !== undefined
      ? { dosageFormId: input.dosageFormId }
      : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    ...(input.publicationStatus !== undefined
      ? { publicationStatus: input.publicationStatus }
      : {}),
    ...(input.indication !== undefined
      ? { indication: sanitizeStoredRichText(input.indication) }
      : {}),
    ...(input.composition !== undefined
      ? { composition: sanitizeStoredRichText(input.composition) }
      : {}),
    ...(input.package !== undefined ? { package: input.package } : {}),
    ...(input.flavour !== undefined ? { flavour: input.flavour } : {}),
    ...(input.atcClassification !== undefined
      ? { atcClassification: input.atcClassification }
      : {}),
    ...(input.dosages !== undefined
      ? { dosages: normalizeDosages(input.dosages) as Prisma.InputJsonValue }
      : {}),
  } satisfies Prisma.ProductUpdateInput;
}

async function replaceChildCollections(
  tx: Prisma.TransactionClient,
  productIdValue: bigint,
  input: UpdateProductRequest,
) {
  if (input.images !== undefined) {
    assertSinglePrimaryImage(input.images);
    await tx.productImage.deleteMany({ where: { productId: productIdValue } });
    const data = imageCreateManyData(productIdValue, input.images);
    if (data.length > 0) await tx.productImage.createMany({ data });
  }

  if (input.warnings !== undefined) {
    await tx.productWarning.deleteMany({ where: { productId: productIdValue } });
    const data = warningCreateManyData(productIdValue, input.warnings);
    if (data.length > 0) await tx.productWarning.createMany({ data });
  }
}

async function atomicProductUpdate(
  tx: Prisma.TransactionClient,
  product: ProductModel,
  input: UpdateProductRequest,
  data: Prisma.ProductUpdateInput,
) {
  if (product.catalogEligible) throw new ProductServiceError(409, "Use the general product edit/publish route.");
  const expected = expectedDate(input.expectedUpdatedAt);
  const nextExpectedMillisecond = expected
    ? new Date(expected.getTime() + 1)
    : null;
  const where = {
    id: product.id,
    deletedAt: null,
    catalogEligible: false,
    ...(expected && nextExpectedMillisecond
      ? { updatedAt: { gte: expected, lt: nextExpectedMillisecond } }
      : {}),
  };
  const result = await tx.product.updateMany({
    where,
    data: { ...data, updatedAt: new Date() },
  });
  if (result.count !== 1) {
    throw new ProductServiceError(
      409,
      "Product was modified by another user; reload and retry",
    );
  }
}

export const productsService = {
  async findPage(
    query: ProductListQuery = DEFAULT_PRODUCT_LIST_QUERY,
  ): Promise<{ products: ProductListRow[]; total: number }> {
    const normalizedQuery = { ...DEFAULT_PRODUCT_LIST_QUERY, ...query };
    const where = productWhere(normalizedQuery);

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        select: productListSelect,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (normalizedQuery.page - 1) * normalizedQuery.pageSize,
        take: normalizedQuery.pageSize,
      }),
      prisma.product.count({ where }),
    ]);
    return { products, total };
  },

  async findPublicPage(
    query: ProductListQuery = DEFAULT_PRODUCT_LIST_QUERY,
  ): Promise<{ products: ProductListRow[]; total: number }> {
    const normalizedQuery = { ...DEFAULT_PRODUCT_LIST_QUERY, ...query };
    const where = publicProductWhere(normalizedQuery);

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        select: productListSelect,
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        skip: (normalizedQuery.page - 1) * normalizedQuery.pageSize,
        take: normalizedQuery.pageSize,
      }),
      prisma.product.count({ where }),
    ]);
    return { products, total };
  },

  findById(id: string): Promise<ProductModel | null> {
    return prisma.product.findFirst({
      where: { id: parseCatalogId(id), deletedAt: null },
      include: productInclude,
    });
  },

  findLatestPublic(): Promise<ProductModel | null> {
    return prisma.product.findFirst({
      where: publicProductWhere(DEFAULT_PRODUCT_LIST_QUERY),
      include: productInclude,
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    });
  },

  findPublicById(id: string): Promise<ProductModel | null> {
    return prisma.product.findFirst({
      where: {
        id: parseCatalogId(id),
        ...publicCatalogScope,
      },
      include: productInclude,
    });
  },

  async create(input: CreateProductRequest): Promise<ProductModel> {
    assertSinglePrimaryImage(input.images);

    return runInTransaction(
      async (tx) => {
        await assertCatalogWritable(tx);
        await assertCategoryAssignable(tx, input.categoryId);
        await assertDosageFormAssignable(tx, input.dosageFormId);

        const publicationStatus = input.publicationStatus ?? "DRAFT";
        const savedProduct = await tx.product.create({
          data: {
            categoryId: categoryId(input.categoryId),
            name: input.name,
            type: input.type ?? "internal",
            dosageFormId: input.dosageFormId ?? null,
            isActive: input.isActive ?? true,
            publicationStatus,
            publishedAt: publicationStatus === "PUBLISHED" ? new Date() : null,
            indication: sanitizeStoredRichText(input.indication ?? null),
            composition: sanitizeStoredRichText(input.composition ?? null),
            package: input.package ?? null,
            flavour: input.flavour ?? null,
            atcClassification: input.atcClassification ?? null,
            dosages: normalizeDosages(input.dosages) as Prisma.InputJsonValue,
          },
        });

        const images = imageCreateManyData(savedProduct.id, input.images);
        if (images.length > 0) await tx.productImage.createMany({ data: images });
        const warnings = warningCreateManyData(savedProduct.id, input.warnings);
        if (warnings.length > 0)
          await tx.productWarning.createMany({ data: warnings });

        return reloadProduct(savedProduct.id, tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  async update(
    product: ProductModel,
    input: UpdateProductRequest,
  ): Promise<ProductModel> {
    return runInTransaction(
      async (tx) => {
        await assertCatalogWritable(tx);
        await assertCategoryAssignable(tx, input.categoryId);
        await assertDosageFormAssignable(tx, input.dosageFormId);
        await atomicProductUpdate(tx, product, input, productData(input));
        await replaceChildCollections(tx, product.id, input);
        return reloadProduct(product.id, tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  async publish(
    product: ProductModel,
    input: PublishProductRequest,
  ): Promise<ProductModel> {
    return runInTransaction(
      async (tx) => {
        await assertCatalogWritable(tx);
        await assertCategoryAssignable(tx, input.categoryId);
        await assertDosageFormAssignable(tx, input.dosageFormId);
        await atomicProductUpdate(tx, product, input, {
          ...productData(input),
          publicationStatus: "PUBLISHED",
          publishedAt: new Date(),
        });
        await replaceChildCollections(tx, product.id, input);
        return reloadProduct(product.id, tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  async softDelete(product: ProductModel): Promise<ProductModel> {
    return runInTransaction(async tx => {
      await assertCatalogWritable(tx);
      return tx.product.update({
        where: { id: product.id },
        data: { deletedAt: new Date() },
        include: productInclude,
      });
    });
  },

  async attachImage(
    product: ProductModel,
    input: {
      imageUrl: string;
      publicId?: string | null;
      isPrimary?: boolean;
      sortOrder?: number;
    },
  ): Promise<ProductModel> {
    return runInTransaction(
      async (tx) => {
        await assertCatalogWritable(tx);
        await tx.$queryRaw`SELECT id FROM public.products WHERE id=${product.id} AND deleted_at IS NULL FOR UPDATE`;
        const current = await tx.product.findFirst({where:{id:product.id,deletedAt:null}});
        if (!current || current.catalogEligible) {
          throw new ProductServiceError(409,"Use the general product edit route for general images.");
        }
        const currentImages = await tx.productImage.findMany({
          where: { productId: product.id },
        });

        if (currentImages.length >= 5) {
          throw new ProductServiceError(
            400,
            "A product can have at most 5 images",
          );
        }

        const isPrimary = input.isPrimary ?? false;
        if (isPrimary && currentImages.some((image) => image.isPrimary)) {
          throw new ProductServiceError(400, "Only one image can be primary");
        }

        await tx.productImage.create({
          data: {
            productId: product.id,
            imageUrl: input.imageUrl,
            publicId: input.publicId ?? null,
            isPrimary,
            sortOrder: input.sortOrder ?? currentImages.length,
          },
        });
        return reloadProduct(product.id, tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },
};
