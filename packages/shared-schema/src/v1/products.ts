import { catalogApiNotFoundSchema } from "./catalog-settings";
import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";
import { productTypeListQuerySchema, productTypeSchema } from "./product-type";
import {
  productCategoryDtoSchema,
  productCategoryIdParamSchema,
  productCategoryOptionDtoSchema,
  publicProductCategorySummarySchema,
} from "./product-categories";
import { dosageFormSummaryDtoSchema } from "./dosage-forms";

export const productIdParamSchema = z
  .string()
  .regex(/^\d+$/, "Expected numeric id");
export const warningStatusSchema = z.enum([
  "CONSULT_DOCTOR",
  "NOT_RECOMMENDED",
]);
export const publicationStatusSchema = z.enum(["DRAFT", "PUBLISHED"]);
export const PRODUCT_MAX_DOSAGES = 20;
export const PRODUCT_ATC_CLASSIFICATION_MAX_LENGTH = 200;
export const productListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().min(1).max(128).optional(),
  categoryId: productCategoryIdParamSchema.optional(),
  publicationStatus: publicationStatusSchema.optional(),
  /** Only items created at or after this time (dashboard date range). */
  createdFrom: isoDateStringSchema.optional(),
  type: productTypeListQuerySchema,
  isActive: z
    .preprocess((value) => {
      if (typeof value === "boolean") return value;
      if (value === "true") return true;
      if (value === "false") return false;
      return value;
    }, z.boolean())
    .optional(),
});

export const productDosageSchema = z.object({
  id: z.string().uuid().optional(),
  labelTitle: z.string().trim().min(1).max(100).nullable().optional(),
  description: z.string().trim().min(1).nullable().optional(),
});

export const productImagePayloadSchema = z.object({
  imageUrl: z.string().trim().min(1).nullable().optional(),
  publicId: z.string().trim().min(1).nullable().optional(),
  isPrimary: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export const attachProductImageRequestSchema = z
  .object({
    imageUrl: z.string().trim().min(1),
    publicId: z.string().trim().min(1).nullable().optional(),
    isPrimary: z.boolean().optional(),
    sortOrder: z.number().int().min(0).optional(),
  })
  .strict();

export const productWarningPayloadSchema = z.object({
  labelTitle: z.string().trim().min(1).max(100).nullable().optional(),
  status: warningStatusSchema.nullable().optional(),
  description: z.string().trim().min(1).nullable().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

const productBasePayloadSchema = z.object({
  categoryId: productCategoryIdParamSchema.nullable().optional(),
  name: z.string().trim().min(1).max(255),
  type: productTypeSchema.optional(),
  dosageFormId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().optional(),
  publicationStatus: publicationStatusSchema.optional(),
  /** General catalog eligibility/description require the reviewed general-product flow (#59). */
  catalogEligible: z.never().optional(),
  description: z.never().optional(),
  /** Rich text: editor HTML, URL-encoded by the dashboard, sanitized on write. */
  indication: z.string().trim().min(1).nullable().optional(),
  /** Rich text: editor HTML, URL-encoded by the dashboard, sanitized on write. */
  composition: z.string().trim().min(1).nullable().optional(),
  package: z.string().trim().min(1).max(255).nullable().optional(),
  flavour: z.string().trim().max(100).nullable().optional(),
  atcClassification: z
    .string()
    .trim()
    .min(1)
    .max(PRODUCT_ATC_CLASSIFICATION_MAX_LENGTH)
    .nullable()
    .optional(),
  dosages: z.array(productDosageSchema).max(PRODUCT_MAX_DOSAGES).optional(),
  images: z.array(productImagePayloadSchema).max(5).optional(),
  warnings: z.array(productWarningPayloadSchema).max(6).optional(),
});

export const createProductRequestSchema = productBasePayloadSchema;
export const updateProductRequestSchema = productBasePayloadSchema
  .partial()
  .extend({
    expectedUpdatedAt: isoDateStringSchema.optional(),
  })
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one field is required",
  );

export const publishProductRequestSchema = productBasePayloadSchema
  .pick({
    categoryId: true,
    name: true,
    type: true,
    dosageFormId: true,
    indication: true,
    composition: true,
    package: true,
    atcClassification: true,
  })
  .required({
    categoryId: true,
    name: true,
    dosageFormId: true,
    indication: true,
    composition: true,
    package: true,
    atcClassification: true,
  })
  .merge(
    z.object({
      // `.required()` above still lets null through for nullable fields.
      dosageFormId: z.string().uuid(),
      images: z
        .array(productImagePayloadSchema.required({ imageUrl: true }))
        .min(1)
        .max(5),
      dosages: z
        .array(
          productDosageSchema.required({ labelTitle: true, description: true }),
        )
        .min(1)
        .max(PRODUCT_MAX_DOSAGES),
      warnings: z
        .array(
          productWarningPayloadSchema.required({
            labelTitle: true,
            status: true,
            description: true,
          }),
        )
        .max(6)
        .optional(),
      expectedUpdatedAt: isoDateStringSchema.optional(),
      catalogEligible: z.never().optional(),
      description: z.never().optional(),
    }),
  );

/** Explicit general-product writes; never silently convert a legacy clinical row.
 * New image pairs require a server-issued finalized product upload receipt.
 * Existing pairs retained on the same product do not need a new receipt. */
export const generalProductImageSchema = z.object({
  imageUrl: z.string().trim().min(1).max(2048).url().refine(value => {
    try {
      const url = new URL(value);
      return value.startsWith("https://") && !url.username && !url.password
        && !/[\\\x00-\x1f\x7f]/.test(value) && !url.hash;
    } catch { return false; }
  }, "Use a safe HTTPS image URL"),
  publicId: z.string().trim().min(1).max(255),
  receipt: z.string().min(1).max(4096).optional(),
  isPrimary: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(4).optional(),
}).strict();

const generalProductFields = z.object({
  name: z.string().trim().min(1).max(255),
  categoryId: productCategoryIdParamSchema.nullable().optional(),
  description: z.string().max(20000).nullable().optional(),
  images: z.array(generalProductImageSchema).max(5).optional(),
  isActive: z.boolean().optional(),
}).strict();
export const createGeneralProductRequestSchema = generalProductFields;
export const updateGeneralProductRequestSchema = generalProductFields.partial().extend({
  expectedUpdatedAt: isoDateStringSchema,
}).strict().refine(value => Object.keys(value).length > 1, "At least one edit is required");
export const publishGeneralProductRequestSchema = generalProductFields.partial().extend({
  expectedUpdatedAt: isoDateStringSchema,
}).strict();

export type GeneralProductImage = z.infer<typeof generalProductImageSchema>;
export type CreateGeneralProductRequest = z.infer<typeof createGeneralProductRequestSchema>;
export type UpdateGeneralProductRequest = z.infer<typeof updateGeneralProductRequestSchema>;
export type PublishGeneralProductRequest = z.infer<typeof publishGeneralProductRequestSchema>;

export const productDosageDtoSchema = z.object({
  id: z.string().uuid(),
  labelTitle: z.string().nullable(),
  description: z.string().nullable(),
});

export const productImageDtoSchema = z.object({
  id: z.string(),
  imageUrl: z.string().nullable(),
  publicId: z.string().nullable(),
  isPrimary: z.boolean(),
  sortOrder: z.number(),
  createdAt: isoDateStringSchema,
});

export const productWarningDtoSchema = z.object({
  id: z.string(),
  labelTitle: z.string().nullable(),
  status: warningStatusSchema.nullable(),
  description: z.string().nullable(),
  sortOrder: z.number(),
  createdAt: isoDateStringSchema,
});

export const productDtoSchema = z.object({
  id: z.string(),
  categoryId: z.string().nullable(),
  category: productCategoryDtoSchema.nullable(),
  name: z.string(),
  type: productTypeSchema,
  dosageFormId: z.string().uuid().nullable(),
  dosageForm: dosageFormSummaryDtoSchema.nullable(),
  isActive: z.boolean(),
  publicationStatus: publicationStatusSchema,
  publishedAt: isoDateStringSchema.nullable(),
  // Legacy cached DTOs and the separately authenticated open feed may omit these.
  description: z.string().nullable().optional(),
  catalogEligible: z.boolean().optional(),
  indication: z.string().nullable(),
  composition: z.string().nullable(),
  package: z.string().nullable(),
  flavour: z.string().nullable(),
  atcClassification: z.string().nullable(),
  dosages: z.array(productDosageDtoSchema),
  images: z.array(productImageDtoSchema),
  warnings: z.array(productWarningDtoSchema),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
  deletedAt: isoDateStringSchema.nullable(),
});

export const productListItemDtoSchema = z.object({
  id: z.string(),
  categoryId: z.string().nullable(),
  category: productCategoryOptionDtoSchema.nullable(),
  name: z.string(),
  type: productTypeSchema,
  dosageFormId: z.string().uuid().nullable(),
  dosageForm: dosageFormSummaryDtoSchema.nullable(),
  publicationStatus: publicationStatusSchema,
  isActive: z.boolean(),
  catalogEligible: z.boolean().optional(),
  primaryImageUrl: z.string().nullable(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
  deletedAt: isoDateStringSchema.nullable(),
});

export const productListResponseSchema = z.object({
  data: z.array(productListItemDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

export const openProductListQuerySchema = productListQuerySchema.pick({
  page: true,
  pageSize: true,
  q: true,
  categoryId: true,
  type: true,
});

export const openProductListResponseSchema = z.object({
  data: z.array(productDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

export const productsApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/products",
    alias: "listProducts",
    parameters: [
      { name: "query", type: "Query", schema: productListQuerySchema },
    ],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: productListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/admin/products/:id",
    alias: "getProduct",
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(productDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/products",
    alias: "createProduct",
    parameters: [
      { name: "body", type: "Body", schema: createProductRequestSchema },
    ],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(productDtoSchema),
  },
  {
    method: "put",
    path: "/api/v1/admin/products/:id",
    alias: "updateProduct",
    parameters: [
      { name: "body", type: "Body", schema: updateProductRequestSchema },
    ],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(productDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/products/:id/images",
    alias: "attachProductImage",
    description:
      "Attach an uploaded media asset (by opaque id) to a product as an image.",
    parameters: [
      { name: "body", type: "Body", schema: attachProductImageRequestSchema },
    ],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(productDtoSchema),
  },
  {
    method: "delete",
    path: "/api/v1/admin/products/:id",
    alias: "deleteProduct",
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(productDtoSchema),
  },
]);

/** Deliberate public allowlist; no clinical, storage identity, workflow or
 * staff-only flags. The API returns eligible published products only. */
export const publicProductListItemDtoSchema = z.object({
  id: productIdParamSchema,
  name: z.string(),
  categoryId: z.string().nullable(),
  category: publicProductCategorySummarySchema.nullable(),
  primaryImageUrl: generalProductImageSchema.shape.imageUrl.nullable(),
}).strict();
export const publicProductImageDtoSchema = z.object({
  imageUrl: generalProductImageSchema.shape.imageUrl,
  isPrimary: z.boolean(),
  sortOrder: z.number().int(),
}).strict();
export const publicProductDtoSchema = publicProductListItemDtoSchema.extend({
  description: z.string().nullable(),
  images: z.array(publicProductImageDtoSchema),
}).strict();
export const publicProductListResponseSchema = productListResponseSchema.extend({
  data: z.array(publicProductListItemDtoSchema),
});
export type PublicProductDto = z.infer<typeof publicProductDtoSchema>;
export type PublicProductListItemDto = z.infer<typeof publicProductListItemDtoSchema>;

export const generalProductsApi = makeApi([
  {
    method: "post", path: "/api/v1/admin/products/general", alias: "createGeneralProduct",
    parameters: [{ name: "body", type: "Body", schema: createGeneralProductRequestSchema }],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(productDtoSchema),
  },
  {
    method: "put", path: "/api/v1/admin/products/general/:id", alias: "updateGeneralProduct",
    parameters: [{ name: "body", type: "Body", schema: updateGeneralProductRequestSchema }],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(productDtoSchema),
  },
  {
    method: "post", path: "/api/v1/admin/products/general/:id/publish", alias: "publishGeneralProduct",
    parameters: [{ name: "body", type: "Body", schema: publishGeneralProductRequestSchema }],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(productDtoSchema),
  },
]);

export const publicProductsApi = makeApi([
  {
    method: "get",
    path: "/api/v1/public/products",
    alias: "listPublicProducts",
    parameters: [
      { name: "query", type: "Query", schema: productListQuerySchema },
    ],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: publicProductListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/public/products/latest",
    alias: "getLatestProduct",
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(publicProductDtoSchema),
  },
  {
    method: "get",
    path: "/api/v1/public/products/:id",
    alias: "getPublicProduct",
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(publicProductDtoSchema),
  },
]);

export const openProductsApi = makeApi([
  {
    method: "get",
    path: "/api/v1/open/products",
    alias: "listOpenProducts",
    parameters: [
      { name: "query", type: "Query", schema: openProductListQuerySchema },
    ],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: openProductListResponseSchema,
  },
]);

export type CreateProductRequest = z.infer<typeof createProductRequestSchema>;
export type UpdateProductRequest = z.infer<typeof updateProductRequestSchema>;
export type PublishProductRequest = z.infer<typeof publishProductRequestSchema>;
export type AttachProductImageRequest = z.infer<
  typeof attachProductImageRequestSchema
>;
export type ProductDto = z.infer<typeof productDtoSchema>;
export type ProductListItemDto = z.infer<typeof productListItemDtoSchema>;
export type ProductListQuery = z.infer<typeof productListQuerySchema>;
export type OpenProductListQuery = z.infer<typeof openProductListQuerySchema>;
export type ProductDosageDto = z.infer<typeof productDosageDtoSchema>;
export type ProductImageDto = z.infer<typeof productImageDtoSchema>;
export type ProductWarningDto = z.infer<typeof productWarningDtoSchema>;
