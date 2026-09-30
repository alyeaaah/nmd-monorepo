import crypto from "node:crypto";
import { type EntityManager, IsNull } from "typeorm";
import { AppDataSource } from "../../../config/data-source";
import { Product, type ProductDosage } from "../../../entities/Product";
import { ProductImage } from "../../../entities/ProductImage";
import { ProductWarning } from "../../../entities/ProductWarning";
import type {
  CreateProductRequest,
  ProductDto,
  ProductListItemDto,
  ProductListQuery,
  PublishProductRequest,
  UpdateProductRequest,
} from "@repo/shared-schema";
import {
  toProductCategoryDto,
  toProductCategoryOptionDto,
  lockCategoryForUpdate,
} from "../product-categories/product-categories.service";

const productRepository = () => AppDataSource.getRepository(Product);

const DEFAULT_PRODUCT_LIST_QUERY: ProductListQuery = {
  page: 1,
  pageSize: 20,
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

function toDosageDto(dosage: ProductDosage) {
  return {
    id: dosage.id,
    labelTitle: dosage.label_title ?? null,
    description: dosage.description ?? null,
  };
}

function createImages(
  manager: EntityManager,
  images?: CreateProductRequest["images"],
) {
  return (images ?? []).map((image) =>
    manager.getRepository(ProductImage).create({
      imageUrl: image.imageUrl ?? null,
      isPrimary: image.isPrimary ?? false,
      sortOrder: image.sortOrder ?? 0,
    }),
  );
}

function createWarnings(
  manager: EntityManager,
  warnings?: CreateProductRequest["warnings"],
) {
  return (warnings ?? []).map((warning) =>
    manager.getRepository(ProductWarning).create({
      labelTitle: warning.labelTitle ?? null,
      status: warning.status ?? null,
      description: warning.description ?? null,
      sortOrder: warning.sortOrder ?? 0,
    }),
  );
}

function assertSinglePrimaryImage(images?: CreateProductRequest["images"]) {
  const primaries = (images ?? []).filter((image) => image.isPrimary);
  if (primaries.length > 1) {
    throw new ProductServiceError(400, "Only one image can be primary");
  }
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
    throw new ProductServiceError(400, "Product category not found");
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

function primaryImageUrl(product: Product): string | null {
  const images = (product.images ?? []).slice().sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    return a.sortOrder - b.sortOrder;
  });
  return images[0]?.imageUrl ?? null;
}

export function toProductListItemDto(product: Product): ProductListItemDto {
  return {
    id: product.id,
    categoryId: product.categoryId ?? null,
    category: product.category
      ? toProductCategoryOptionDto(product.category)
      : null,
    name: product.name,
    dosageForm: product.dosageForm ?? null,
    publicationStatus: product.publicationStatus,
    isActive: product.isActive,
    primaryImageUrl: primaryImageUrl(product),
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

async function replaceChildCollections(
  product: Product,
  input: UpdateProductRequest,
  manager: EntityManager,
): Promise<Product> {
  if (input.images !== undefined) {
    assertSinglePrimaryImage(input.images);
    await manager.getRepository(ProductImage).delete({ productId: product.id });
    product.images = createImages(manager, input.images);
  }

  if (input.warnings !== undefined) {
    await manager
      .getRepository(ProductWarning)
      .delete({ productId: product.id });
    product.warnings = createWarnings(manager, input.warnings);
  }

  return product;
}

function assertExpectedUpdatedAt(
  product: Product,
  expectedUpdatedAt?: string,
): void {
  if (!expectedUpdatedAt) return;

  const current = product.updatedAt.toISOString();
  if (current !== expectedUpdatedAt) {
    throw new ProductServiceError(
      409,
      "Product was modified by another user; reload and retry",
    );
  }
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
  async findPage(
    query: ProductListQuery = DEFAULT_PRODUCT_LIST_QUERY,
  ): Promise<{ products: Product[]; total: number }> {
    const normalizedQuery = { ...DEFAULT_PRODUCT_LIST_QUERY, ...query };

    const queryBuilder = productRepository()
      .createQueryBuilder("product")
      .leftJoinAndSelect("product.category", "category")
      .leftJoinAndSelect("product.images", "image")
      .where("product.deleted_at IS NULL");

    if (normalizedQuery.q) {
      queryBuilder.andWhere("product.name ILIKE :q", {
        q: `%${normalizedQuery.q}%`,
      });
    }

    if (normalizedQuery.categoryId !== undefined) {
      queryBuilder.andWhere("product.category_id = :categoryId", {
        categoryId: normalizedQuery.categoryId,
      });
    }

    if (normalizedQuery.publicationStatus !== undefined) {
      queryBuilder.andWhere("product.publication_status = :publicationStatus", {
        publicationStatus: normalizedQuery.publicationStatus,
      });
    }

    if (normalizedQuery.isActive !== undefined) {
      queryBuilder.andWhere("product.is_active = :isActive", {
        isActive: normalizedQuery.isActive,
      });
    }

    queryBuilder
      .orderBy("product.created_at", "DESC")
      .addOrderBy("product.id", "DESC")
      .skip((normalizedQuery.page - 1) * normalizedQuery.pageSize)
      .take(normalizedQuery.pageSize);

    const [products, total] = await queryBuilder.getManyAndCount();
    return { products, total };
  },

  findById(id: string): Promise<Product | null> {
    return productRepository().findOne({
      where: { id, deletedAt: IsNull() },
      relations: { category: true, images: true, warnings: true },
    });
  },

  async create(input: CreateProductRequest): Promise<Product> {
    assertSinglePrimaryImage(input.images);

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
        images: createImages(manager, input.images),
        warnings: createWarnings(manager, input.warnings),
      });

      const savedProduct = await manager.getRepository(Product).save(product);
      return reloadProduct(savedProduct.id, manager);
    });
  },

  async update(
    product: Product,
    input: UpdateProductRequest,
  ): Promise<Product> {
    assertExpectedUpdatedAt(product, input.expectedUpdatedAt);

    return AppDataSource.transaction(async (manager) => {
      await assertCategoryAssignable(manager, input.categoryId);

      const lockedProduct = await manager
        .getRepository(Product)
        .findOneOrFail({ where: { id: product.id } });

      assertExpectedUpdatedAt(lockedProduct, input.expectedUpdatedAt);

      applyDraftUpdates(lockedProduct, input);
      await replaceChildCollections(lockedProduct, input, manager);

      const savedProduct = await manager
        .getRepository(Product)
        .save(lockedProduct);
      return reloadProduct(savedProduct.id, manager);
    });
  },

  async publish(
    product: Product,
    input: PublishProductRequest,
  ): Promise<Product> {
    assertExpectedUpdatedAt(product, input.expectedUpdatedAt);

    return AppDataSource.transaction(async (manager) => {
      await assertCategoryAssignable(manager, input.categoryId);

      const lockedProduct = await manager
        .getRepository(Product)
        .findOneOrFail({ where: { id: product.id } });

      assertExpectedUpdatedAt(lockedProduct, input.expectedUpdatedAt);

      applyDraftUpdates(lockedProduct, input as UpdateProductRequest);
      await replaceChildCollections(
        lockedProduct,
        input as UpdateProductRequest,
        manager,
      );
      recordPublicationStatus(lockedProduct, "PUBLISHED");

      const savedProduct = await manager
        .getRepository(Product)
        .save(lockedProduct);
      return reloadProduct(savedProduct.id, manager);
    });
  },

  async softDelete(product: Product): Promise<Product> {
    await productRepository().softRemove(product);
    return product;
  },

  /**
   * Attach a Cloudinary-hosted image URL to a product as a product image.
   * Enforces the 5-image cap and single-primary rule. The image has already
   * been uploaded to Cloudinary (see the media module), so only the secure
   * delivery URL is stored here.
   */
  async attachImage(
    product: Product,
    input: {
      imageUrl: string;
      isPrimary?: boolean;
      sortOrder?: number;
    },
  ): Promise<Product> {
    return AppDataSource.transaction(async (manager) => {
      const imageRepo = manager.getRepository(ProductImage);
      const currentImages = await imageRepo.find({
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

      const image = imageRepo.create({
        productId: product.id,
        imageUrl: input.imageUrl,
        isPrimary,
        sortOrder: input.sortOrder ?? currentImages.length,
      });

      await imageRepo.save(image);
      return reloadProduct(product.id, manager);
    });
  },
};
