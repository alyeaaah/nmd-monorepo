import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

export const productCategoryIdParamSchema = z.string().regex(/^\d+$/, "Expected numeric id");

export const productCategoryPayloadSchema = z.object({
  name: z.string().trim().min(1).max(48),
  description: z.string().trim().max(255).nullable().optional(),
  status: z.boolean().optional()
});

export const createProductCategoryRequestSchema = productCategoryPayloadSchema;
export const updateProductCategoryRequestSchema = productCategoryPayloadSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "At least one field is required"
);

export const productCategoryDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  status: z.boolean(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
  deletedAt: isoDateStringSchema.nullable()
});

export const productCategoriesApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/product-categories",
    alias: "listProductCategories",
    response: dataResponseSchema(z.array(productCategoryDtoSchema))
  },
  {
    method: "get",
    path: "/api/v1/admin/product-categories/:id",
    alias: "getProductCategory",
    response: dataResponseSchema(productCategoryDtoSchema)
  },
  {
    method: "post",
    path: "/api/v1/admin/product-categories",
    alias: "createProductCategory",
    parameters: [{ name: "body", type: "Body", schema: createProductCategoryRequestSchema }],
    response: dataResponseSchema(productCategoryDtoSchema)
  },
  {
    method: "put",
    path: "/api/v1/admin/product-categories/:id",
    alias: "updateProductCategory",
    parameters: [{ name: "body", type: "Body", schema: updateProductCategoryRequestSchema }],
    response: dataResponseSchema(productCategoryDtoSchema)
  },
  {
    method: "delete",
    path: "/api/v1/admin/product-categories/:id",
    alias: "deleteProductCategory",
    response: dataResponseSchema(productCategoryDtoSchema)
  }
]);

export type CreateProductCategoryRequest = z.infer<typeof createProductCategoryRequestSchema>;
export type UpdateProductCategoryRequest = z.infer<typeof updateProductCategoryRequestSchema>;
export type ProductCategoryDto = z.infer<typeof productCategoryDtoSchema>;
