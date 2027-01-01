import { catalogApiNotFoundSchema } from "./catalog-settings";
import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";
import { productTypeFilterSchema } from "./product-type";

export const productCategoryIdParamSchema = z
  .string()
  .regex(/^\d+$/, "Expected numeric id");

export const productCategoryPayloadSchema = z.object({
  name: z.string().trim().min(1).max(48),
  description: z.string().trim().max(255).nullable().optional(),
  status: z.boolean().optional(),
});

export const productCategoryListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().min(1).max(128).optional(),
  // Only categories that contain products of these types. The public list
  // always requires at least one visible product; the admin list returns all
  // categories when omitted.
  type: productTypeFilterSchema,
  status: z
    .preprocess((value) => {
      if (typeof value === "boolean") return value;
      if (value === "true") return true;
      if (value === "false") return false;
      return value;
    }, z.boolean())
    .optional(),
});

export const createProductCategoryRequestSchema = productCategoryPayloadSchema;
export const updateProductCategoryRequestSchema = productCategoryPayloadSchema
  .partial()
  .extend({ expectedUpdatedAt: isoDateStringSchema })
  .refine(
    (value) => value.name !== undefined || value.description !== undefined || value.status !== undefined,
    "At least one field is required",
  );

export const productCategoryDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  status: z.boolean(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
  deletedAt: isoDateStringSchema.nullable(),
});

export const productCategoryListResponseSchema = z.object({
  data: z.array(productCategoryDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

// Public categories are navigation labels only, not the historical admin
// description or lifecycle metadata.
export const publicProductCategorySummarySchema = z.object({
  id: z.string(), name: z.string(),
}).strict();
export const publicProductCategoryListResponseSchema = productCategoryListResponseSchema.extend({
  data: z.array(publicProductCategorySummarySchema),
});
export type PublicProductCategorySummaryDto = z.infer<typeof publicProductCategorySummarySchema>;

export const productCategoryOptionDtoSchema = productCategoryDtoSchema.pick({
  id: true,
  name: true,
  status: true,
});

export const productCategoriesApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/product-categories",
    alias: "listProductCategories",
    parameters: [
      { name: "query", type: "Query", schema: productCategoryListQuerySchema },
    ],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: productCategoryListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/admin/product-categories/options",
    alias: "listProductCategoryOptions",
    parameters: [
      { name: "query", type: "Query", schema: productCategoryListQuerySchema },
    ],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(z.array(productCategoryOptionDtoSchema)),
  },
  {
    method: "get",
    path: "/api/v1/admin/product-categories/:id",
    alias: "getProductCategory",
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(productCategoryDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/product-categories",
    alias: "createProductCategory",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: createProductCategoryRequestSchema,
      },
    ],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(productCategoryDtoSchema),
  },
  {
    method: "put",
    path: "/api/v1/admin/product-categories/:id",
    alias: "updateProductCategory",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: updateProductCategoryRequestSchema,
      },
    ],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(productCategoryDtoSchema),
  },
  {
    method: "delete",
    path: "/api/v1/admin/product-categories/:id",
    alias: "deleteProductCategory",
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(productCategoryDtoSchema),
  },
]);

export const publicProductCategoriesApi = makeApi([
  {
    method: "get",
    path: "/api/v1/public/product-categories",
    alias: "listPublicProductCategories",
    parameters: [
      { name: "query", type: "Query", schema: productCategoryListQuerySchema },
    ],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: publicProductCategoryListResponseSchema,
  },
]);

export type CreateProductCategoryRequest = z.infer<
  typeof createProductCategoryRequestSchema
>;
export type UpdateProductCategoryRequest = z.infer<
  typeof updateProductCategoryRequestSchema
>;
export type ProductCategoryListQuery = z.infer<
  typeof productCategoryListQuerySchema
>;
export type ProductCategoryDto = z.infer<typeof productCategoryDtoSchema>;
export type ProductCategoryListResponse = z.infer<
  typeof productCategoryListResponseSchema
>;
export type ProductCategoryOptionDto = z.infer<
  typeof productCategoryOptionDtoSchema
>;
