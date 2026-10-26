import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";
import { publicationStatusSchema } from "./products";
import { journalCategoryOptionDtoSchema } from "./journal-categories";

export const journalIdParamSchema = z
  .string()
  .regex(/^\d+$/, "Expected numeric id");

export const journalAccessTypeSchema = z.enum([
  "OPEN_ACCESS",
  "HCP_ONLY",
  "SUBSCRIPTION",
  "METADATA_SUMMARY",
]);

export const journalCopyrightStatusSchema = z.enum([
  "COPYRIGHTED",
  "LICENSED",
  "PUBLIC_DOMAIN",
  "PERMISSION_GRANTED",
]);

export const journalAttachmentSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1),
  url: z.string().trim().min(1).optional(),
  mimeType: z.string().trim().min(1).optional(),
  sizeBytes: z.number().int().min(0).optional(),
});

export const journalKeyPointSchema = z.object({
  value: z.string().trim().min(1, "Key point is required."),
});

export const journalListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().min(1).max(128).optional(),
  categoryId: journalIdParamSchema.optional(),
  publicationStatus: publicationStatusSchema.optional(),
});

export const hcpJournalSortSchema = z.enum(["newest", "oldest", "title"]);

export const hcpJournalListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(9),
  q: z.string().trim().min(1).max(128).optional(),
  categoryId: journalIdParamSchema.optional(),
  accessType: journalAccessTypeSchema.optional(),
  year: z.coerce.number().int().min(1900).max(3000).optional(),
  sort: hcpJournalSortSchema.default("newest"),
});

const journalBasePayloadSchema = z.object({
  categoryId: journalIdParamSchema.nullable().optional(),
  title: z.string().trim().min(1).max(255),
  sourceUrl: z.string().trim().url().max(500),
  attachments: z.array(journalAttachmentSchema).min(1).max(5),
  evidenceSummary: z.string().trim().min(1),
  abstract: z.string().trim().min(1),
  keyPoints: z.array(journalKeyPointSchema).min(1).max(10),
  accessType: journalAccessTypeSchema,
  authorName: z.string().trim().min(1).max(160),
  publisher: z.string().trim().min(1).max(160),
  copyrightStatus: journalCopyrightStatusSchema,
  lastReviewed: isoDateStringSchema,
  publicationStatus: publicationStatusSchema.optional(),
});

export const createJournalRequestSchema = journalBasePayloadSchema;
export const updateJournalRequestSchema = journalBasePayloadSchema
  .partial()
  .extend({ expectedUpdatedAt: isoDateStringSchema.optional() })
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one field is required",
  );
export const publishJournalRequestSchema = journalBasePayloadSchema.extend({
  expectedUpdatedAt: isoDateStringSchema.optional(),
});

// Read model: the write rules (min/max counts) are enforced on input only. A
// stored row that predates a rule must still render instead of failing the
// client's response validation and leaving the page on its loading skeleton.
export const journalDtoSchema = journalBasePayloadSchema.extend({
  attachments: z.array(journalAttachmentSchema),
  keyPoints: z.array(journalKeyPointSchema),
  id: z.string(),
  category: journalCategoryOptionDtoSchema.nullable(),
  publicationStatus: publicationStatusSchema,
  contentOwner: z.string().nullable(),
  publishedAt: isoDateStringSchema.nullable(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
  deletedAt: isoDateStringSchema.nullable(),
});

export const journalListItemDtoSchema = z.object({
  id: z.string(),
  title: z.string(),
  categoryId: z.string().nullable(),
  category: journalCategoryOptionDtoSchema.nullable(),
  accessType: journalAccessTypeSchema,
  contentOwner: z.string().nullable(),
  publicationStatus: publicationStatusSchema,
  updatedAt: isoDateStringSchema,
});

export const journalListResponseSchema = z.object({
  data: z.array(journalListItemDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

export const hcpJournalListItemDtoSchema = z.object({
  id: z.string(),
  title: z.string(),
  categoryId: z.string().nullable(),
  category: journalCategoryOptionDtoSchema.nullable(),
  accessType: journalAccessTypeSchema,
  contentOwner: z.string().nullable(),
  summary: z.string(),
  sourceLabel: z.string(),
  year: z.number().int().nullable(),
  publishedAt: isoDateStringSchema.nullable(),
  updatedAt: isoDateStringSchema,
});

export const hcpJournalListResponseSchema = z.object({
  data: z.array(hcpJournalListItemDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
  filters: z.object({
    years: z.array(z.number().int()),
    categories: z
      .array(z.object({ id: z.string(), name: z.string() }))
      .default([]),
  }),
});

export const hcpJournalDetailDtoSchema = journalDtoSchema.pick({
  id: true,
  categoryId: true,
  category: true,
  title: true,
  sourceUrl: true,
  attachments: true,
  evidenceSummary: true,
  abstract: true,
  keyPoints: true,
  accessType: true,
  authorName: true,
  publisher: true,
  copyrightStatus: true,
  lastReviewed: true,
  publishedAt: true,
  updatedAt: true,
});

export const journalApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/journals",
    alias: "listJournals",
    parameters: [
      { name: "query", type: "Query", schema: journalListQuerySchema },
    ],
    response: journalListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/admin/journals/:id",
    alias: "getJournal",
    response: dataResponseSchema(journalDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/journals",
    alias: "createJournal",
    parameters: [
      { name: "body", type: "Body", schema: createJournalRequestSchema },
    ],
    response: dataResponseSchema(journalDtoSchema),
  },
  {
    method: "put",
    path: "/api/v1/admin/journals/:id",
    alias: "updateJournal",
    parameters: [
      { name: "body", type: "Body", schema: updateJournalRequestSchema },
    ],
    response: dataResponseSchema(journalDtoSchema),
  },
  {
    method: "delete",
    path: "/api/v1/admin/journals/:id",
    alias: "deleteJournal",
    response: dataResponseSchema(journalDtoSchema),
  },
]);

export const journalReadStatusSchema = z.object({
  isRead: z.boolean(),
  readAt: z.string().datetime().nullable(),
});
export const updateJournalReadStatusSchema = z.object({ isRead: z.boolean() });

export const hcpJournalApi = makeApi([
  {
    method: "get",
    path: "/api/v1/hcp/journals/:id/read-status",
    alias: "getJournalReadStatus",
    parameters: [{ name: "id", type: "Path", schema: journalIdParamSchema }],
    response: dataResponseSchema(journalReadStatusSchema),
  },
  {
    method: "put",
    path: "/api/v1/hcp/journals/:id/read-status",
    alias: "setJournalReadStatus",
    parameters: [
      { name: "id", type: "Path", schema: journalIdParamSchema },
      { name: "body", type: "Body", schema: updateJournalReadStatusSchema },
    ],
    response: dataResponseSchema(journalReadStatusSchema),
  },
  {
    method: "get",
    path: "/api/v1/hcp/journals",
    alias: "listHcpJournals",
    parameters: [
      { name: "query", type: "Query", schema: hcpJournalListQuerySchema },
    ],
    response: hcpJournalListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/hcp/journals/:id",
    alias: "getHcpJournal",
    response: dataResponseSchema(hcpJournalDetailDtoSchema),
  },
]);

export type CreateJournalRequest = z.infer<typeof createJournalRequestSchema>;
export type UpdateJournalRequest = z.infer<typeof updateJournalRequestSchema>;
export type PublishJournalRequest = z.infer<typeof publishJournalRequestSchema>;
export type JournalAccessType = z.infer<typeof journalAccessTypeSchema>;
export type JournalCopyrightStatus = z.infer<
  typeof journalCopyrightStatusSchema
>;

export type JournalListQuery = z.infer<typeof journalListQuerySchema>;
export type HcpJournalListQuery = z.infer<typeof hcpJournalListQuerySchema>;
export type JournalDto = z.infer<typeof journalDtoSchema>;
export type JournalListItemDto = z.infer<typeof journalListItemDtoSchema>;
export type JournalListResponse = z.infer<typeof journalListResponseSchema>;
export type HcpJournalListItemDto = z.infer<typeof hcpJournalListItemDtoSchema>;
export type HcpJournalListResponse = z.infer<typeof hcpJournalListResponseSchema>;
export const recentJournalReadDtoSchema = z.object({
  journalId: z.string(),
  title: z.string(),
  readAt: isoDateStringSchema,
});
export type RecentJournalReadDto = z.infer<typeof recentJournalReadDtoSchema>;

export type HcpJournalDetailDto = z.infer<typeof hcpJournalDetailDtoSchema>;
