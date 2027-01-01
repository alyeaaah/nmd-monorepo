import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

export const newsCategoryIdParamSchema = z
  .string()
  .regex(/^\d+$/, "Expected numeric id");

export const newsCategorySlugParamSchema = z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Expected a section slug");

export const newsCategoryPayloadSchema = z.object({
  name: z.string().trim().min(1).max(48),
  description: z.string().trim().max(255).nullable().optional(),
  status: z.boolean().optional(),
});

export const newsCategoryListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().min(1).max(128).optional(),
  sortBy: z.enum(["name", "createdAt", "updatedAt"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
  status: z
    .preprocess((value) => {
      if (typeof value === "boolean") return value;
      if (value === "true") return true;
      if (value === "false") return false;
      return value;
    }, z.boolean())
    .optional(),
});

export const createNewsCategoryRequestSchema = newsCategoryPayloadSchema;
export const updateNewsCategoryRequestSchema = newsCategoryPayloadSchema
  .partial()
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one field is required",
  );

export const newsCategoryInUseErrorSchema = z.object({
  error: z.string(),
  code: z.literal("CATEGORY_IN_USE"),
  categoryId: newsCategoryIdParamSchema,
  referenceCount: z.number().int().positive().safe(),
});

export const newsCategoryDtoSchema = z.object({
  id: z.string(),
  slug: newsCategorySlugParamSchema,
  name: z.string(),
  description: z.string().nullable(),
  status: z.boolean(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
  deletedAt: isoDateStringSchema.nullable(),
});

export const newsCategoryListResponseSchema = z.object({
  data: z.array(newsCategoryDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

export const newsCategoryOptionDtoSchema = newsCategoryDtoSchema.pick({
  id: true,
  slug: true,
  name: true,
  status: true,
});

export const newsCategoriesApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/news/categories",
    alias: "listNewsCategories",
    parameters: [
      { name: "query", type: "Query", schema: newsCategoryListQuerySchema },
    ],
    response: newsCategoryListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/admin/news/categories/options",
    alias: "listNewsCategoryOptions",
    parameters: [
      { name: "query", type: "Query", schema: newsCategoryListQuerySchema },
    ],
    response: dataResponseSchema(z.array(newsCategoryOptionDtoSchema)),
  },
  {
    method: "get",
    path: "/api/v1/admin/news/categories/:id",
    alias: "getNewsCategory",
    response: dataResponseSchema(newsCategoryDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/news/categories",
    alias: "createNewsCategory",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: createNewsCategoryRequestSchema,
      },
    ],
    response: dataResponseSchema(newsCategoryDtoSchema),
  },
  {
    method: "put",
    path: "/api/v1/admin/news/categories/:id",
    alias: "updateNewsCategory",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: updateNewsCategoryRequestSchema,
      },
    ],
    response: dataResponseSchema(newsCategoryDtoSchema),
  },
  {
    method: "delete",
    path: "/api/v1/admin/news/categories/:id",
    alias: "deleteNewsCategory",
    response: dataResponseSchema(newsCategoryDtoSchema),
  },
]);

export const publicNewsCategoriesApi = makeApi([
  {
    method: "get",
    path: "/api/v1/public/news-categories",
    alias: "listPublicNewsCategories",
    parameters: [
      { name: "query", type: "Query", schema: newsCategoryListQuerySchema },
    ],
    response: newsCategoryListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/public/news-categories/:slug",
    alias: "getPublicNewsCategoryBySlug",
    parameters: [{ name: "slug", type: "Path", schema: newsCategorySlugParamSchema }],
    response: dataResponseSchema(newsCategoryDtoSchema),
  },
]);

export type CreateNewsCategoryRequest = z.infer<
  typeof createNewsCategoryRequestSchema
>;
export type UpdateNewsCategoryRequest = z.infer<
  typeof updateNewsCategoryRequestSchema
>;
export type NewsCategoryListQuery = z.infer<typeof newsCategoryListQuerySchema>;
export type NewsCategoryDto = z.infer<typeof newsCategoryDtoSchema>;
export type NewsCategoryListResponse = z.infer<
  typeof newsCategoryListResponseSchema
>;
export type NewsCategoryOptionDto = z.infer<typeof newsCategoryOptionDtoSchema>;
