import { IsNull } from "typeorm";
import { AppDataSource } from "../../../config/data-source";
import { ProductCategory } from "../../../entities/ProductCategory";
import type { ProductCategoryDto } from "@repo/shared-schema";

export interface ProductCategoryInput {
  name: string;
  description?: string | null;
  status?: boolean;
}

export type UpdateProductCategoryInput = Partial<ProductCategoryInput>;

const productCategoryRepository = () => AppDataSource.getRepository(ProductCategory);

export function toProductCategoryDto(category: ProductCategory): ProductCategoryDto {
  return {
    id: category.id,
    name: category.name,
    description: category.description ?? null,
    status: category.status,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
    deletedAt: category.deletedAt?.toISOString() ?? null
  };
}

export const productCategoriesService = {
  findAll(): Promise<ProductCategory[]> {
    return productCategoryRepository().find({
      where: { deletedAt: IsNull() },
      order: { createdAt: "DESC" }
    });
  },

  findById(id: string): Promise<ProductCategory | null> {
    return productCategoryRepository().findOne({
      where: { id, deletedAt: IsNull() }
    });
  },

  create(input: ProductCategoryInput): Promise<ProductCategory> {
    const category = productCategoryRepository().create({
      name: input.name,
      description: input.description ?? null,
      status: input.status ?? true
    });
    return productCategoryRepository().save(category);
  },

  async update(
    category: ProductCategory,
    input: UpdateProductCategoryInput
  ): Promise<ProductCategory> {
    if (input.name !== undefined) category.name = input.name;
    if (input.description !== undefined) category.description = input.description;
    if (input.status !== undefined) category.status = input.status;

    return productCategoryRepository().save(category);
  },

  async softDelete(category: ProductCategory): Promise<ProductCategory> {
    await productCategoryRepository().softRemove(category);
    return category;
  }
};
