import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";
import {
  newsCategoryDtoSchema,
  newsCategoryIdParamSchema,
  newsCategoryOptionDtoSchema,
} from "./news-categories";
import { publicationStatusSchema } from "./products";

export const newsIdParamSchema = z
  .string()
  .regex(/^\d+$/, "Expected numeric id");

export const newsListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().min(1).max(128).optional(),
  categoryId: newsCategoryIdParamSchema.optional(),
  publicationStatus: publicationStatusSchema.optional(),
  /** Only items created at or after this time (dashboard date range). */
  createdFrom: isoDateStringSchema.optional(),
  sortBy: z
    .enum(["title", "publishedAt", "createdAt", "updatedAt"])
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

const newsBasePayloadSchema = z.object({
  categoryId: newsCategoryIdParamSchema.nullable().optional(),
  title: z.string().trim().min(1).max(255),
  author: z.string().trim().min(1).max(120).nullable().optional(),
  thumbnailUrl: z.string().trim().min(1).nullable().optional(),
  thumbnailPublicId: z.string().trim().min(1).nullable().optional(),
  content: z.string().trim().min(1).nullable().optional(),
  metaDescription: z.string().trim().min(1).max(300).nullable().optional(),
  slug: z.string().trim().min(1).max(512).nullable().optional(),
  publicationStatus: publicationStatusSchema.optional(),
});

function requirePublishFields(
  value: {
    categoryId?: string | null;
    author?: string | null;
    thumbnailUrl?: string | null;
    content?: string | null;
  },
  context: z.RefinementCtx,
) {
  const requiredFields = [
    ["categoryId", value.categoryId, "Category is required to publish."],
    ["author", value.author, "Author is required to publish."],
    ["thumbnailUrl", value.thumbnailUrl, "Thumbnail is required to publish."],
    ["content", value.content, "Content is required to publish."],
  ] as const;

  for (const [path, fieldValue, message] of requiredFields) {
    if (!fieldValue) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: [path],
        message,
      });
    }
  }
}

export const createNewsRequestSchema = newsBasePayloadSchema.superRefine(
  (value, context) => {
    if (value.publicationStatus === "PUBLISHED") {
      requirePublishFields(value, context);
    }
  },
);
export const updateNewsRequestSchema = newsBasePayloadSchema
  .partial()
  .extend({
    expectedRevisionVersion: z.number().int().positive().optional(),
  })
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one field is required",
  );

export const publishNewsRequestSchema = newsBasePayloadSchema
  .pick({
    title: true,
  })
  .required({
    title: true,
  })
  .extend({
    categoryId: newsCategoryIdParamSchema,
    author: z.string().trim().min(1).max(120),
    thumbnailUrl: z.string().trim().min(1),
    content: z.string().trim().min(1),
    thumbnailPublicId: z.string().trim().min(1).nullable().optional(),
    expectedUpdatedAt: isoDateStringSchema.optional(),
  });

export const newsDtoSchema = z.object({
  id: z.string(),
  revisionVersion: z.number().int().positive().optional(),
  categoryId: z.string().nullable(),
  category: newsCategoryDtoSchema.nullable(),
  title: z.string(),
  author: z.string().nullable(),
  thumbnailUrl: z.string().nullable(),
  thumbnailPublicId: z.string().nullable(),
  content: z.string().nullable(),
  metaDescription: z.string().nullable(),
  slug: z.string().nullable(),
  publicationStatus: publicationStatusSchema,
  publishedAt: isoDateStringSchema.nullable(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
  deletedAt: isoDateStringSchema.nullable(),
});

export const newsListItemDtoSchema = z.object({
  id: z.string(),
  revisionVersion: z.number().int().positive().optional(),
  categoryId: z.string().nullable(),
  category: newsCategoryOptionDtoSchema.nullable(),
  title: z.string(),
  author: z.string().nullable(),
  content: z.string().nullable(),
  thumbnailUrl: z.string().nullable(),
  metaDescription: z.string().nullable(),
  slug: z.string().nullable(),
  publicationStatus: publicationStatusSchema,
  publishedAt: isoDateStringSchema.nullable(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
  deletedAt: isoDateStringSchema.nullable(),
});

export const newsListResponseSchema = z.object({
  data: z.array(newsListItemDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

export const newsApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/news",
    alias: "listNews",
    parameters: [{ name: "query", type: "Query", schema: newsListQuerySchema }],
    response: newsListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/admin/news/:id",
    alias: "getNews",
    response: dataResponseSchema(newsDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/news",
    alias: "createNews",
    parameters: [
      { name: "body", type: "Body", schema: createNewsRequestSchema },
    ],
    response: dataResponseSchema(newsDtoSchema),
  },
  {
    method: "put",
    path: "/api/v1/admin/news/:id",
    alias: "updateNews",
    parameters: [
      { name: "body", type: "Body", schema: updateNewsRequestSchema },
    ],
    response: dataResponseSchema(newsDtoSchema),
  },
  {
    method: "patch",
    path: "/api/v1/admin/news/:id",
    alias: "patchNews",
    parameters: [
      { name: "body", type: "Body", schema: updateNewsRequestSchema },
    ],
    response: dataResponseSchema(newsDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/news/:id/publish",
    alias: "publishNews",
    parameters: [
      { name: "body", type: "Body", schema: publishNewsRequestSchema },
    ],
    response: dataResponseSchema(newsDtoSchema),
  },
  {
    method: "delete",
    path: "/api/v1/admin/news/:id",
    alias: "deleteNews",
    parameters: [{
      name: "expectedRevisionVersion",
      type: "Query",
      schema: z.number().int().positive().optional(),
    }],
    response: dataResponseSchema(newsDtoSchema),
  },
]);

export const publicNewsApi = makeApi([
  {
    method: "get",
    path: "/api/v1/public/news",
    alias: "listPublicNews",
    parameters: [{ name: "query", type: "Query", schema: newsListQuerySchema }],
    response: newsListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/public/news/:id",
    alias: "getPublicNews",
    response: dataResponseSchema(newsDtoSchema),
  },
]);

export type CreateNewsRequest = z.infer<typeof createNewsRequestSchema>;
export type UpdateNewsRequest = z.infer<typeof updateNewsRequestSchema>;
export type PublishNewsRequest = z.infer<typeof publishNewsRequestSchema>;
export type NewsListQuery = z.infer<typeof newsListQuerySchema>;
export type NewsDto = z.infer<typeof newsDtoSchema>;
export type NewsListItemDto = z.infer<typeof newsListItemDtoSchema>;
export type NewsListResponse = z.infer<typeof newsListResponseSchema>;
