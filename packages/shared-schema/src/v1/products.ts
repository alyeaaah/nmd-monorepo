import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";
import { productCategoryDtoSchema, productCategoryIdParamSchema } from "./product-categories";

export const productIdParamSchema = z.string().regex(/^\d+$/, "Expected numeric id");
export const dosageFormSchema = z.enum(["tablet", "syrup"]);
export const warningStatusSchema = z.enum(["CONSULT_DOCTOR", "NOT_RECOMMENDED"]);

export const productDosageSchema = z.object({
  id: z.string().uuid().optional(),
  labelTitle: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1)
});

export const productImagePayloadSchema = z.object({
  imageUrl: z.string().trim().min(1),
  isPrimary: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional()
});

export const productWarningPayloadSchema = z.object({
  labelTitle: z.string().trim().min(1).max(100),
  status: warningStatusSchema,
  description: z.string().trim().min(1),
  sortOrder: z.number().int().min(0).optional()
});

export const productPayloadSchema = z.object({
  categoryId: productCategoryIdParamSchema,
  name: z.string().trim().min(1).max(255),
  dosageForm: dosageFormSchema,
  isActive: z.boolean().optional(),
  indication: z.string().trim().min(1),
  composition: z.string().trim().min(1),
  package: z.string().trim().min(1).max(255),
  flavour: z.string().trim().max(100).nullable().optional(),
  atcClassification: z.string().trim().min(1).max(50),
  dosages: z.array(productDosageSchema).optional(),
  images: z.array(productImagePayloadSchema).max(5).optional(),
  warnings: z.array(productWarningPayloadSchema).max(6).optional()
});

export const createProductRequestSchema = productPayloadSchema;
export const updateProductRequestSchema = productPayloadSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "At least one field is required"
);

export const productDosageDtoSchema = z.object({
  id: z.string().uuid(),
  labelTitle: z.string(),
  description: z.string()
});

export const productImageDtoSchema = z.object({
  id: z.string(),
  imageUrl: z.string(),
  isPrimary: z.boolean(),
  sortOrder: z.number(),
  createdAt: isoDateStringSchema
});

export const productWarningDtoSchema = z.object({
  id: z.string(),
  labelTitle: z.string(),
  status: warningStatusSchema,
  description: z.string(),
  sortOrder: z.number(),
  createdAt: isoDateStringSchema
});

export const productDtoSchema = z.object({
  id: z.string(),
  categoryId: z.string(),
  category: productCategoryDtoSchema.nullable(),
  name: z.string(),
  dosageForm: dosageFormSchema,
  isActive: z.boolean(),
  indication: z.string(),
  composition: z.string(),
  package: z.string(),
  flavour: z.string().nullable(),
  atcClassification: z.string(),
  dosages: z.array(productDosageDtoSchema),
  images: z.array(productImageDtoSchema),
  warnings: z.array(productWarningDtoSchema),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
  deletedAt: isoDateStringSchema.nullable()
});

export const productsApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/products",
    alias: "listProducts",
    response: dataResponseSchema(z.array(productDtoSchema))
  },
  {
    method: "get",
    path: "/api/v1/admin/products/:id",
    alias: "getProduct",
    response: dataResponseSchema(productDtoSchema)
  },
  {
    method: "post",
    path: "/api/v1/admin/products",
    alias: "createProduct",
    parameters: [{ name: "body", type: "Body", schema: createProductRequestSchema }],
    response: dataResponseSchema(productDtoSchema)
  },
  {
    method: "put",
    path: "/api/v1/admin/products/:id",
    alias: "updateProduct",
    parameters: [{ name: "body", type: "Body", schema: updateProductRequestSchema }],
    response: dataResponseSchema(productDtoSchema)
  },
  {
    method: "delete",
    path: "/api/v1/admin/products/:id",
    alias: "deleteProduct",
    response: dataResponseSchema(productDtoSchema)
  }
]);

export type CreateProductRequest = z.infer<typeof createProductRequestSchema>;
export type UpdateProductRequest = z.infer<typeof updateProductRequestSchema>;
export type ProductDto = z.infer<typeof productDtoSchema>;
export type ProductDosageDto = z.infer<typeof productDosageDtoSchema>;
export type ProductImageDto = z.infer<typeof productImageDtoSchema>;
export type ProductWarningDto = z.infer<typeof productWarningDtoSchema>;
