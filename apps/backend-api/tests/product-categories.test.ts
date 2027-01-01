import assert from "node:assert/strict";
import { test } from "node:test";
import {
  openProductListQuerySchema,
  openProductsApi,
  productDtoSchema,
  productListQuerySchema,
  publicProductCategoriesApi,
  publicProductsApi,
  productCategoryListQuerySchema,
  productCategoryListResponseSchema,
  productCategoryOptionDtoSchema,
  productCategoryPayloadSchema,
  updateProductCategoryRequestSchema,
} from "@repo/shared-schema";
import { toProductCategoryDto } from "../src/modules/v1/product-categories/product-categories.service";
import { toProductDto } from "../src/modules/v1/products/products.service";

test("product category query parses false status and pagination defaults", () => {
  const parsed = productCategoryListQuerySchema.parse({
    status: "false",
    page: "2",
    pageSize: "10",
    q: "  pain  ",
  });

  assert.deepEqual(parsed, {
    status: false,
    page: 2,
    pageSize: 10,
    q: "pain",
  });

  assert.deepEqual(productCategoryListQuerySchema.parse({}), {
    page: 1,
    pageSize: 20,
  });
});

test("product category contracts preserve current name and description limits", () => {
  assert.equal(
    productCategoryPayloadSchema.safeParse({ name: "x".repeat(49) }).success,
    false,
  );
  assert.equal(
    productCategoryPayloadSchema.safeParse({
      name: "General",
      description: "x".repeat(256),
    }).success,
    false,
  );
  assert.equal(
    productCategoryPayloadSchema.safeParse({
      name: "General",
      description: "x".repeat(255),
    }).success,
    true,
  );
});

test("public product endpoints use the public v1 prefix", () => {
  const listEndpoint = publicProductsApi.find(
    (endpoint) => endpoint.alias === "listPublicProducts",
  );
  const latestEndpoint = publicProductsApi.find(
    (endpoint) => endpoint.alias === "getLatestProduct",
  );
  const detailEndpoint = publicProductsApi.find(
    (endpoint) => endpoint.alias === "getPublicProduct",
  );

  assert.ok(listEndpoint);
  assert.equal(listEndpoint.method, "get");
  assert.equal(listEndpoint.path, "/api/v1/public/products");
  assert.ok(latestEndpoint);
  assert.equal(latestEndpoint.method, "get");
  assert.equal(latestEndpoint.path, "/api/v1/public/products/latest");
  assert.ok(detailEndpoint);
  assert.equal(detailEndpoint.method, "get");
  assert.equal(detailEndpoint.path, "/api/v1/public/products/:id");

  assert.deepEqual(productListQuerySchema.parse({
    categoryId: "12",
    page: "2",
    pageSize: "8",
  }), {
    categoryId: "12",
    page: 2,
    pageSize: 8,
    type: ["internal"],
  });
  assert.deepEqual(
    productListQuerySchema.parse({ type: "external" }).type,
    ["external"],
  );
  assert.deepEqual(
    productListQuerySchema.parse({ type: "internal, external,internal" }).type,
    ["internal", "external"],
  );
  assert.deepEqual(
    productListQuerySchema.parse({ type: ["internal", "external"] }).type,
    ["internal", "external"],
  );
  assert.equal(
    productListQuerySchema.safeParse({ type: "internal,partner" }).success,
    false,
  );
  assert.equal(
    productListQuerySchema.safeParse({ type: "partner" }).success,
    false,
  );
});

test("open product list exposes a GET collection with safe filters", () => {
  const endpoint = openProductsApi.find(
    (item) => item.alias === "listOpenProducts",
  );
  assert.ok(endpoint);
  assert.equal(endpoint.method, "get");
  assert.equal(endpoint.path, "/api/v1/open/products");
  assert.deepEqual(
    openProductListQuerySchema.parse({ type: "internal,external" }).type,
    ["internal", "external"],
  );
  assert.deepEqual(
    openProductListQuerySchema.parse({
      q: " pain ",
      categoryId: "12",
      page: "2",
      pageSize: "10",
    }),
    { q: "pain", categoryId: "12", page: 2, pageSize: 10, type: ["internal"] },
  );
  assert.equal(
    openProductListQuerySchema.safeParse({ isActive: false }).success,
    true,
  );
  assert.deepEqual(openProductListQuerySchema.parse({ isActive: false }), {
    page: 1,
    pageSize: 20,
    type: ["internal"],
  });
});

test("public product category endpoint uses the public v1 prefix", () => {
  const listEndpoint = publicProductCategoriesApi.find(
    (endpoint) => endpoint.alias === "listPublicProductCategories",
  );

  assert.ok(listEndpoint);
  assert.equal(listEndpoint.method, "get");
  assert.equal(listEndpoint.path, "/api/v1/public/product-categories");
});

test("product category list response uses metadata and options stay minimal", () => {
  const baseCategory = {
    id: "1",
    name: "General",
    description: null,
    status: true,
    createdAt: "2026-09-30T00:00:00.000Z",
    updatedAt: "2026-09-30T00:00:00.000Z",
    deletedAt: null,
  };

  const listResponse = productCategoryListResponseSchema.parse({
    data: [baseCategory],
    meta: { page: 1, pageSize: 20, total: 1 },
  });
  assert.equal(listResponse.meta.total, 1);

  const option = productCategoryOptionDtoSchema.parse(baseCategory);
  assert.deepEqual(Object.keys(option).sort(), ["id", "name", "status"]);
});

test("Prisma catalog DTO mappers serialize bigint identifiers as strings", () => {
  const now = new Date("2026-09-30T00:00:00.000Z");
  const category = {
    id: 9007199254740993n,
    name: "General",
    description: null,
    status: true,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };

  const categoryDto = toProductCategoryDto(category);
  assert.equal(categoryDto.id, "9007199254740993");
  assert.doesNotThrow(() => JSON.stringify(categoryDto));

  const productDto = toProductDto({
    id: 9007199254740995n,
    categoryId: 9007199254740993n,
    category,
    name: "Pain Relief",
    type: "internal",
    description: null,
    catalogEligible: false,
    dosageFormId: "22222222-2222-4222-8222-222222222222",
    dosageForm: {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Tablet",
      iconUrl: null,
      iconPublicId: null,
      createdAt: new Date("2026-11-03T00:00:00.000Z"),
      updatedAt: new Date("2026-11-03T00:00:00.000Z"),
      deletedAt: null,
    },
    isActive: true,
    publicationStatus: "DRAFT",
    publishedAt: null,
    indication: null,
    composition: null,
    package: null,
    flavour: null,
    atcClassification: null,
    dosages: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        label_title: "Adult",
        description: null,
      },
    ],
    images: [
      {
        id: 9007199254740996n,
        productId: 9007199254740995n,
        imageUrl: "https://example.test/image.png",
        isPrimary: true,
        sortOrder: 0,
        createdAt: now,
      },
    ],
    warnings: [
      {
        id: 9007199254740997n,
        productId: 9007199254740995n,
        labelTitle: "Consult",
        status: "CONSULT_DOCTOR",
        description: null,
        sortOrder: 0,
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });

  assert.equal(productDto.id, "9007199254740995");
  assert.equal(productDto.categoryId, "9007199254740993");
  assert.equal(productDto.images[0].id, "9007199254740996");
  assert.equal(productDto.warnings[0].id, "9007199254740997");
  assert.doesNotThrow(() => productDtoSchema.parse(productDto));
  assert.doesNotThrow(() => JSON.stringify(productDto));
});

test("public categories only include categories with a visible product", async (t) => {
  const { prisma } = await import("../src/config/prisma");
  const { productCategoriesService } = await import(
    "../src/modules/v1/product-categories/product-categories.service"
  );
  const wheres: unknown[] = [];
  const originalFindMany = prisma.productCategory.findMany;
  const originalCount = prisma.productCategory.count;
  t.after(() => {
    prisma.productCategory.findMany = originalFindMany;
    prisma.productCategory.count = originalCount;
  });
  prisma.productCategory.findMany = (async (args: { where: unknown }) => {
    wheres.push(args.where);
    return [];
  }) as never;
  prisma.productCategory.count = (async () => 0) as never;

  const visible = {
    catalogEligible: true,
    category: { is: { status: true, deletedAt: null } },
    isActive: true,
    publicationStatus: "PUBLISHED",
    deletedAt: null,
  };

  await productCategoriesService.findPublicPage({ page: 1, pageSize: 100 });
  assert.deepEqual(wheres.at(-1), {
    deletedAt: null,
    status: true,
    products: { some: visible },
  });

  await productCategoriesService.findPublicPage({
    page: 1,
    pageSize: 100,
    type: ["external"],
  });
  assert.deepEqual(wheres.at(-1), {
    deletedAt: null,
    status: true,
    products: { some: { ...visible, type: { in: ["external"] } } },
  });

  // The admin list still returns empty categories when no type is given.
  await productCategoriesService.findPage({ page: 1, pageSize: 20 });
  assert.equal("products" in (wheres.at(-1) as object), false);
});

test("category edits require the observed version and at least one editable field", () => {
  const version = "2026-09-30T00:00:00.000Z";
  assert.equal(updateProductCategoryRequestSchema.safeParse({name:"General"}).success,false);
  assert.equal(updateProductCategoryRequestSchema.safeParse({expectedUpdatedAt:version}).success,false);
  assert.deepEqual(updateProductCategoryRequestSchema.parse({name:" General ",expectedUpdatedAt:version}),{name:"General",expectedUpdatedAt:version});
  assert.equal(updateProductCategoryRequestSchema.safeParse({status:false,expectedUpdatedAt:"bad"}).success,false);
});
