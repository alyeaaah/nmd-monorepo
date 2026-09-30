import assert from "node:assert/strict";
import { test } from "node:test";
import {
  productCategoryListQuerySchema,
  productCategoryListResponseSchema,
  productCategoryOptionDtoSchema,
  productCategoryPayloadSchema,
} from "@repo/shared-schema";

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
