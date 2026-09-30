import {
  Brackets,
  type EntityManager,
  IsNull,
  type SelectQueryBuilder,
} from "typeorm";
import { AppDataSource } from "../../../config/data-source";
import { Product } from "../../../entities/Product";
import { ProductCategory } from "../../../entities/ProductCategory";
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

export type UpdateProductCategoryInput = Partial<ProductCategoryInput>;

const productCategoryRepository = () =>
  AppDataSource.getRepository(ProductCategory);
const DEFAULT_CATEGORY_LIST_QUERY: ProductCategoryListQuery = {
  page: 1,
  pageSize: 20,
};

export class ProductCategoryServiceError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function toProductCategoryDto(
  category: ProductCategory,
): ProductCategoryDto {
  return {
    id: category.id,
    name: category.name,
    description: category.description ?? null,
    status: category.status,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
    deletedAt: category.deletedAt?.toISOString() ?? null,
  };
}

export function toProductCategoryOptionDto(
  category: ProductCategory,
): ProductCategoryOptionDto {
  return {
    id: category.id,
    name: category.name,
    status: category.status,
  };
}

function applyCategoryListQuery(
  queryBuilder: SelectQueryBuilder<ProductCategory>,
  query: ProductCategoryListQuery,
) {
  queryBuilder.where("category.deleted_at IS NULL");

  if (query.q) {
    queryBuilder.andWhere(
      new Brackets((where) => {
        where.where("category.name ILIKE :q", { q: `%${query.q}%` });
      }),
    );
  }

  if (query.status !== undefined) {
    queryBuilder.andWhere("category.status = :status", {
      status: query.status,
    });
  }

  return queryBuilder;
}

export const productCategoriesService = {
  async findPage(
    query: ProductCategoryListQuery = DEFAULT_CATEGORY_LIST_QUERY,
  ): Promise<{ categories: ProductCategory[]; total: number }> {
    const normalizedQuery = {
      ...DEFAULT_CATEGORY_LIST_QUERY,
      ...query,
    };
    const queryBuilder = applyCategoryListQuery(
      productCategoryRepository().createQueryBuilder("category"),
      normalizedQuery,
    )
      .orderBy("category.created_at", "DESC")
      .addOrderBy("category.id", "DESC")
      .skip((normalizedQuery.page - 1) * normalizedQuery.pageSize)
      .take(normalizedQuery.pageSize);

    const [categories, total] = await queryBuilder.getManyAndCount();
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
    const queryBuilder = applyCategoryListQuery(
      productCategoryRepository().createQueryBuilder("category"),
      normalizedQuery,
    )
      .orderBy("category.name", "ASC")
      .addOrderBy("category.id", "ASC")
      .take(normalizedQuery.pageSize);

    return queryBuilder.getMany();
  },

  findById(id: string): Promise<ProductCategory | null> {
    return productCategoryRepository().findOne({
      where: { id, deletedAt: IsNull() },
    });
  },

  create(input: ProductCategoryInput): Promise<ProductCategory> {
    const category = productCategoryRepository().create({
      name: input.name,
      description: input.description ?? null,
      status: input.status ?? true,
    });
    return productCategoryRepository().save(category);
  },

  async update(
    category: ProductCategory,
    input: UpdateProductCategoryInput,
  ): Promise<ProductCategory> {
    if (input.name !== undefined) category.name = input.name;
    if (input.description !== undefined)
      category.description = input.description;
    if (input.status !== undefined) category.status = input.status;

    return productCategoryRepository().save(category);
  },

  async softDelete(category: ProductCategory): Promise<ProductCategory> {
    return AppDataSource.transaction(async (manager) => {
      const lockedCategory = await lockCategoryForUpdate(manager, category.id);
      if (!lockedCategory) {
        throw new ProductCategoryServiceError(
          404,
          "Product category not found",
        );
      }

      const liveProductCount = await manager.getRepository(Product).count({
        where: { categoryId: category.id, deletedAt: IsNull() },
      });
      if (liveProductCount > 0) {
        throw new ProductCategoryServiceError(
          409,
          "Product category is used by active products and cannot be deleted",
        );
      }

      await manager.getRepository(ProductCategory).softRemove(lockedCategory);
      return lockedCategory;
    });
  },
};

export async function lockCategoryForUpdate(
  manager: EntityManager,
  categoryId: string,
): Promise<ProductCategory | null> {
  return manager
    .getRepository(ProductCategory)
    .createQueryBuilder("category")
    .setLock("pessimistic_write")
    .where("category.id = :categoryId", { categoryId })
    .andWhere("category.deleted_at IS NULL")
    .getOne();
}
