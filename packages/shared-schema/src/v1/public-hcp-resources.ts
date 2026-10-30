import { makeApi } from "@zodios/core";
import { z } from "zod";
import { premiumContentTypeSchema } from "./premium-contents";

export const publicHcpResourceQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(3),
});

const metaSchema = z.object({
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
});

export const publicJournalPreviewSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.string().nullable(),
  summary: z.string(),
  author: z.string(),
  publisher: z.string(),
  year: z.number().int(),
});

export const publicPremiumContentPreviewSchema = z.object({
  id: z.string(),
  title: z.string(),
  type: premiumContentTypeSchema,
  summary: z.string(),
  thumbnailUrl: z.string().nullable(),
  durationMinutes: z.number().int().nullable(),
  readingTimeMinutes: z.number().int().nullable(),
});

export const publicJournalListResponseSchema = z.object({
  data: z.array(publicJournalPreviewSchema),
  meta: metaSchema,
});

export const publicPremiumContentListResponseSchema = z.object({
  data: z.array(publicPremiumContentPreviewSchema),
  meta: metaSchema,
});

export const publicHcpResourcesApi = makeApi([
  {
    method: "get",
    path: "/api/v1/public/journals",
    alias: "listPublicJournals",
    parameters: [
      { name: "query", type: "Query", schema: publicHcpResourceQuerySchema },
    ],
    response: publicJournalListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/public/premium-contents",
    alias: "listPublicPremiumContents",
    parameters: [
      { name: "query", type: "Query", schema: publicHcpResourceQuerySchema },
    ],
    response: publicPremiumContentListResponseSchema,
  },
]);

export type PublicHcpResourceQuery = z.infer<
  typeof publicHcpResourceQuerySchema
>;
export type PublicJournalPreview = z.infer<typeof publicJournalPreviewSchema>;
export type PublicPremiumContentPreview = z.infer<
  typeof publicPremiumContentPreviewSchema
>;
