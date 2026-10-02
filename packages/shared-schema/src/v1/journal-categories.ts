import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

export const journalCategoryIdParamSchema = z
  .string()
  .regex(/^\d+$/, "Expected numeric id");

export const journalCategoryPayloadSchema = z.object({
  name: z.string().trim().min(1).max(48),
  description: z.string().trim().max(255).nullable().optional(),
  status: z.boolean().optional(),
});

export const journalCategoryListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().min(1).max(128).optional(),
  status: z
    .preprocess((value) => {
      if (typeof value === "boolean") return value;
      if (value === "true") return true;
      if (value === "false") return false;
      return value;
    }, z.boolean())
    .optional(),
});

export const createJournalCategoryRequestSchema = journalCategoryPayloadSchema;
export const updateJournalCategoryRequestSchema = journalCategoryPayloadSchema
  .partial()
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one field is required",
  );

export const journalCategoryDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  status: z.boolean(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
  deletedAt: isoDateStringSchema.nullable(),
});

export const journalCategoryOptionDtoSchema = journalCategoryDtoSchema.pick({
  id: true,
  name: true,
  status: true,
});

export const journalCategoryListResponseSchema = z.object({
  data: z.array(journalCategoryDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

export const journalCategoryApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/journals/categories",
    alias: "listJournalCategories",
    parameters: [
      { name: "query", type: "Query", schema: journalCategoryListQuerySchema },
    ],
    response: journalCategoryListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/admin/journals/categories/options",
    alias: "listJournalCategoryOptions",
    response: dataResponseSchema(z.array(journalCategoryOptionDtoSchema)),
  },
  {
    method: "get",
    path: "/api/v1/admin/journals/categories/:id",
    alias: "getJournalCategory",
    response: dataResponseSchema(journalCategoryDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/journals/categories",
    alias: "createJournalCategory",
    parameters: [
      { name: "body", type: "Body", schema: createJournalCategoryRequestSchema },
    ],
    response: dataResponseSchema(journalCategoryDtoSchema),
  },
  {
    method: "put",
    path: "/api/v1/admin/journals/categories/:id",
    alias: "updateJournalCategory",
    parameters: [
      { name: "body", type: "Body", schema: updateJournalCategoryRequestSchema },
    ],
    response: dataResponseSchema(journalCategoryDtoSchema),
  },
  {
    method: "delete",
    path: "/api/v1/admin/journals/categories/:id",
    alias: "deleteJournalCategory",
    response: dataResponseSchema(journalCategoryDtoSchema),
  },
]);

export type CreateJournalCategoryRequest = z.infer<
  typeof createJournalCategoryRequestSchema
>;
export type UpdateJournalCategoryRequest = z.infer<
  typeof updateJournalCategoryRequestSchema
>;
export type JournalCategoryListQuery = z.infer<
  typeof journalCategoryListQuerySchema
>;
export type JournalCategoryDto = z.infer<typeof journalCategoryDtoSchema>;
export type JournalCategoryOptionDto = z.infer<
  typeof journalCategoryOptionDtoSchema
>;
export type JournalCategoryListResponse = z.infer<
  typeof journalCategoryListResponseSchema
>;
