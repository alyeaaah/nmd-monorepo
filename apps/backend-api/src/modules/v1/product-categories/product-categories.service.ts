import { assertCatalogWritable } from "../catalog-settings/catalog-availability";
import { runInTransaction } from "../../../config/transaction";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import { publicCatalogScope } from "../products/public-catalog-scope";
import type {
  ProductCategoryDto,
  ProductCategoryListQuery,
  ProductCategoryOptionDto,
} from "@repo/shared-schema";

export interface ProductCategoryInput {
  name: string;
  description?: string | null;
  status?: boolean;
}

export type UpdateProductCategoryInput = Partial<ProductCategoryInput> & { expectedUpdatedAt: string };
export type ProductCategoryModel = Prisma.ProductCategoryGetPayload<object>;

const DEFAULT_CATEGORY_LIST_QUERY: ProductCategoryListQuery = {
  page: 1,
  pageSize: 20,
};

export class ProductCategoryServiceError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
  }
}

/** QA #44: names are unique (case-insensitive) among live categories. */
async function assertNameAvailable(tx: Prisma.TransactionClient, name: string, excludeId?: bigint) {
  const existing = await tx.productCategory.findFirst({
    where: {
      deletedAt: null,
      name: { equals: name.trim(), mode: Prisma.QueryMode.insensitive },
      ...(excludeId !== undefined ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });
  if (existing) {
    throw new ProductCategoryServiceError(409, "A category with this name already exists");
  }
}

export function parseCatalogId(id: string) {
  try {
    return BigInt(id);
  } catch {
    throw new ProductCategoryServiceError(400, "Invalid id");
  }
}

export function catalogId(id: bigint | number | string | null | undefined) {
  return id == null ? null : id.toString();
}

export function toProductCategoryDto(
  category: ProductCategoryModel,
): ProductCategoryDto {
  return {
    id: catalogId(category.id) ?? "",
    name: category.name,
    description: category.description ?? null,
    status: category.status,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
    deletedAt: category.deletedAt?.toISOString() ?? null,
  };
}

export function toProductCategoryOptionDto(
  category: Pick<ProductCategoryModel, "id" | "name" | "status">,
): ProductCategoryOptionDto {
  return {
    id: catalogId(category.id) ?? "",
    name: category.name,
    status: category.status,
  };
}

function categoryWhere(
  query: ProductCategoryListQuery,
  productScope: Prisma.ProductWhereInput = {},
  options: { requireProducts?: boolean } = {},
) {
  const requireProducts = options.requireProducts || Boolean(query.type);
  return {
    deletedAt: null,
    ...(query.q
      ? { name: { contains: query.q, mode: Prisma.QueryMode.insensitive } }
      : {}),
    ...(query.status !== undefined ? { status: query.status } : {}),
    ...(requireProducts
      ? {
          products: {
            some: {
              ...productScope,
              deletedAt: null,
              ...(query.type ? { type: { in: query.type } } : {}),
            },
          },
        }
      : {}),
  } satisfies Prisma.ProductCategoryWhereInput;
}

export async function lockCategoryForUpdate(
  tx: Prisma.TransactionClient,
  categoryId: string,
): Promise<ProductCategoryModel | null> {
  const id = parseCatalogId(categoryId);
  await tx.$queryRaw`
    SELECT "id"
    FROM "product_categories"
    WHERE "id" = ${id}
      AND "deleted_at" IS NULL
    FOR UPDATE
  `;
  return tx.productCategory.findFirst({ where: { id, deletedAt: null } });
}

export const productCategoriesService = {
  async findPage(
    query: ProductCategoryListQuery = DEFAULT_CATEGORY_LIST_QUERY,
  ): Promise<{ categories: ProductCategoryModel[]; total: number }> {
    const normalizedQuery = { ...DEFAULT_CATEGORY_LIST_QUERY, ...query };
    const where = categoryWhere(normalizedQuery);
    const [categories, total] = await Promise.all([
      prisma.productCategory.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (normalizedQuery.page - 1) * normalizedQuery.pageSize,
        take: normalizedQuery.pageSize,
      }),
      prisma.productCategory.count({ where }),
    ]);
    return { categories, total };
  },

  async findPublicPage(
    query: ProductCategoryListQuery = DEFAULT_CATEGORY_LIST_QUERY,
  ): Promise<{ categories: ProductCategoryModel[]; total: number }> {
    const normalizedQuery = {
      ...DEFAULT_CATEGORY_LIST_QUERY,
      ...query,
      status: true,
    };
    // Only categories with at least one product the public site can show
    // (reviewed for the general catalog, published, active, of the requested type when given), so no filter
    // chip leads to an empty list.
    const where = categoryWhere(
      normalizedQuery,
      publicCatalogScope,
      { requireProducts: true },
    );
    const [categories, total] = await Promise.all([
      prisma.productCategory.findMany({
        where,
        orderBy: [{ name: "asc" }, { id: "asc" }],
        skip: (normalizedQuery.page - 1) * normalizedQuery.pageSize,
        take: normalizedQuery.pageSize,
      }),
      prisma.productCategory.count({ where }),
    ]);
    return { categories, total };
  },

  async listOptions(
    query: ProductCategoryListQuery = DEFAULT_CATEGORY_LIST_QUERY,
  ) {
    const normalizedQuery = {
      ...DEFAULT_CATEGORY_LIST_QUERY,
      ...query,
      status: query.status ?? true,
    };
    return prisma.productCategory.findMany({
      where: categoryWhere(normalizedQuery),
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: normalizedQuery.pageSize,
    });
  },

  findById(id: string): Promise<ProductCategoryModel | null> {
    return prisma.productCategory.findFirst({
      where: { id: parseCatalogId(id), deletedAt: null },
    });
  },

  async create(input: ProductCategoryInput): Promise<ProductCategoryModel> {
    return runInTransaction(async tx => {
      await assertCatalogWritable(tx);
      await assertNameAvailable(tx, input.name);
      return tx.productCategory.create({
        data: {
          name: input.name,
          description: input.description ?? null,
          status: input.status ?? true,
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  },

  async update(
    category: ProductCategoryModel,
    input: UpdateProductCategoryInput,
  ): Promise<ProductCategoryModel> {
    return runInTransaction(async tx => {
      await assertCatalogWritable(tx);
      // The same row lock is used by product assignments and deletion. A
      // category may be inactive without rewriting the products assigned to it.
      const current = await lockCategoryForUpdate(tx, category.id.toString());
      if (!current) throw new ProductCategoryServiceError(404, "Product category not found");
      if (current.updatedAt.getTime() !== new Date(input.expectedUpdatedAt).getTime()) {
        throw new ProductCategoryServiceError(409, "This category has changed. Reload the saved version before editing.", "CATEGORY_VERSION_CONFLICT");
      }
      if (input.name !== undefined) await assertNameAvailable(tx, input.name, category.id);
      return tx.productCategory.update({
        where: { id: category.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          updatedAt: new Date(Math.max(Date.now(), current.updatedAt.getTime() + 1)),
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  },

  async softDelete(category: ProductCategoryModel): Promise<ProductCategoryModel> {
    return runInTransaction(
      async (tx) => {
        await assertCatalogWritable(tx);
        const lockedCategory = await lockCategoryForUpdate(
          tx,
          catalogId(category.id) ?? "",
        );
        if (!lockedCategory) {
          throw new ProductCategoryServiceError(
            404,
            "Product category not found",
          );
        }

        const liveProductCount = await tx.product.count({
          where: { categoryId: category.id, deletedAt: null },
        });
        if (liveProductCount > 0) {
          throw new ProductCategoryServiceError(
            409,
            "Product category is assigned to existing products and cannot be deleted",
          );
        }

        return tx.productCategory.update({
          where: { id: category.id },
          data: { deletedAt: new Date() },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },
};
