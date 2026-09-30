import crypto from "node:crypto";
import { type EntityManager, IsNull } from "typeorm";
import { AppDataSource } from "../../../config/data-source";
import { Product, type ProductDosage } from "../../../entities/Product";
import { ProductImage } from "../../../entities/ProductImage";
import { ProductWarning } from "../../../entities/ProductWarning";
import type {
  CreateProductRequest,
  ProductDto,
  PublishProductRequest,
  UpdateProductRequest,
} from "@repo/shared-schema";
import { toProductCategoryDto } from "../product-categories/product-categories.service";
import { lockCategoryForUpdate } from "../product-categories/product-categories.service";

const productRepository = () => AppDataSource.getRepository(Product);

function normalizeDosages(
  dosages?: CreateProductRequest["dosages"],
): ProductDosage[] {
  return (dosages ?? []).map((dosage) => ({
    id: dosage.id ?? crypto.randomUUID(),
    label_title: dosage.labelTitle ?? null,
    description: dosage.description ?? null,
  }));
}

function toDosageDto(dosage: ProductDosage) {
  return {
    id: dosage.id,
    labelTitle: dosage.label_title ?? null,
    description: dosage.description ?? null,
  };
}

function createImages(images?: CreateProductRequest["images"]) {
  return (images ?? []).map((image) =>
    AppDataSource.getRepository(ProductImage).create({
      imageUrl: image.imageUrl ?? null,
      isPrimary: image.isPrimary ?? false,
      sortOrder: image.sortOrder ?? 0,
    }),
  );
}

function createWarnings(warnings?: CreateProductRequest["warnings"]) {
  return (warnings ?? []).map((warning) =>
    AppDataSource.getRepository(ProductWarning).create({
      labelTitle: warning.labelTitle ?? null,
      status: warning.status ?? null,
      description: warning.description ?? null,
      sortOrder: warning.sortOrder ?? 0,
    }),
  );
}

async function assertCategoryAssignable(
  manager: EntityManager,
  categoryId: string | null | undefined,
) {
  if (!categoryId) {
    return null;
  }

  const category = await lockCategoryForUpdate(manager, categoryId);
  if (!category || !category.status) {
    throw new Error("Product category not found");
  }

  return category;
}

async function reloadProduct(
  id: string,
  manager: EntityManager = AppDataSource.manager,
) {
  return manager.getRepository(Product).findOneOrFail({
    where: { id },
    relations: { category: true, images: true, warnings: true },
  });
}

export function toProductDto(product: Product): ProductDto {
  return {
    id: product.id,
    categoryId: product.categoryId ?? null,
    category: product.category ? toProductCategoryDto(product.category) : null,
    name: product.name,
    dosageForm: product.dosageForm ?? null,
    isActive: product.isActive,
    publicationStatus: product.publicationStatus,
    publishedAt: product.publishedAt?.toISOString() ?? null,
    indication: product.indication ?? null,
    composition: product.composition ?? null,
    package: product.package ?? null,
    flavour: product.flavour ?? null,
    atcClassification: product.atcClassification ?? null,
    dosages: (product.dosages ?? []).map(toDosageDto),
    images: (product.images ?? [])
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((image) => ({
        id: image.id,
        imageUrl: image.imageUrl ?? null,
        isPrimary: image.isPrimary,
        sortOrder: image.sortOrder,
        createdAt: image.createdAt.toISOString(),
      })),
    warnings: (product.warnings ?? [])
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((warning) => ({
        id: warning.id,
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

function applyDraftUpdates(
  product: Product,
  input: UpdateProductRequest,
): Product {
  if (input.categoryId !== undefined) product.categoryId = input.categoryId;
  if (input.name !== undefined) product.name = input.name;
  if (input.dosageForm !== undefined) product.dosageForm = input.dosageForm;
  if (input.isActive !== undefined) product.isActive = input.isActive;
  if (input.publicationStatus !== undefined)
    product.publicationStatus = input.publicationStatus;
  if (input.indication !== undefined) product.indication = input.indication;
  if (input.composition !== undefined) product.composition = input.composition;
  if (input.package !== undefined) product.package = input.package;
  if (input.flavour !== undefined) product.flavour = input.flavour;
  if (input.atcClassification !== undefined)
    product.atcClassification = input.atcClassification;
  if (input.dosages !== undefined)
    product.dosages = normalizeDosages(input.dosages);

  return product;
}

function applyChildUpdates(
  product: Product,
  input: UpdateProductRequest,
  manager: EntityManager,
): Product {
  if (input.images !== undefined) {
    manager.getRepository(ProductImage).delete({ productId: product.id });
    product.images = createImages(input.images);
  }

  if (input.warnings !== undefined) {
    manager.getRepository(ProductWarning).delete({ productId: product.id });
    product.warnings = createWarnings(input.warnings);
  }

  return product;
}

function recordPublicationStatus(
  product: Product,
  publicationStatus: "DRAFT" | "PUBLISHED",
): Product {
  product.publicationStatus = publicationStatus;
  product.publishedAt = publicationStatus === "PUBLISHED" ? new Date() : null;
  return product;
}

export const productsService = {
  findAll(): Promise<Product[]> {
    return productRepository().find({
      where: { deletedAt: IsNull() },
      relations: { category: true, images: true, warnings: true },
      order: { createdAt: "DESC" },
    });
  },

  findById(id: string): Promise<Product | null> {
    return productRepository().findOne({
      where: { id, deletedAt: IsNull() },
      relations: { category: true, images: true, warnings: true },
    });
  },

  async create(input: CreateProductRequest): Promise<Product> {
    return AppDataSource.transaction(async (manager) => {
      await assertCategoryAssignable(manager, input.categoryId);

      const publicationStatus = input.publicationStatus ?? "DRAFT";
      const product = manager.getRepository(Product).create({
        categoryId: input.categoryId ?? null,
        name: input.name,
        dosageForm: input.dosageForm ?? null,
        isActive: input.isActive ?? true,
        publicationStatus,
        publishedAt: publicationStatus === "PUBLISHED" ? new Date() : null,
        indication: input.indication ?? null,
        composition: input.composition ?? null,
        package: input.package ?? null,
        flavour: input.flavour ?? null,
        atcClassification: input.atcClassification ?? null,
        dosages: normalizeDosages(input.dosages),
        images: createImages(input.images),
        warnings: createWarnings(input.warnings),
      });

      const savedProduct = await manager.getRepository(Product).save(product);
      return reloadProduct(savedProduct.id, manager);
    });
  },

  async update(
    product: Product,
    input: UpdateProductRequest,
  ): Promise<Product> {
    return AppDataSource.transaction(async (manager) => {
      await assertCategoryAssignable(manager, input.categoryId);

      applyDraftUpdates(product, input);
      applyChildUpdates(product, input, manager);

      const savedProduct = await manager.getRepository(Product).save(product);
      return reloadProduct(savedProduct.id, manager);
    });
  },

  async publish(
    product: Product,
    input: PublishProductRequest,
  ): Promise<Product> {
    return AppDataSource.transaction(async (manager) => {
      await assertCategoryAssignable(manager, input.categoryId);

      applyDraftUpdates(product, input as UpdateProductRequest);
      applyChildUpdates(product, input as UpdateProductRequest, manager);
      recordPublicationStatus(product, "PUBLISHED");

      const savedProduct = await manager.getRepository(Product).save(product);
      return reloadProduct(savedProduct.id, manager);
    });
  },

  async softDelete(product: Product): Promise<Product> {
    await productRepository().softRemove(product);
    return product;
  },
};
