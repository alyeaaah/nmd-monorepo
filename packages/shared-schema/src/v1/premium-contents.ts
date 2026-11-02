import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";
import { publicationStatusSchema } from "./products";
import { parseVideoUrl, VIDEO_URL_REQUIREMENT } from "../video-source";

export const premiumContentIdParamSchema = z
  .string()
  .regex(/^\d+$/, "Expected numeric id");

export const premiumContentTypeSchema = z.enum(["ARTICLE", "VIDEO"]);
export const premiumContentAccessTypeSchema = z.enum([
  "HCP_ONLY",
  "SUBSCRIPTION",
  "INVITED_HCP",
]);
export const premiumContentCopyrightStatusSchema = z.enum([
  "CLEARED_FOR_PUBLICATION",
  "LICENSED",
  "PERMISSION_GRANTED",
  "INTERNAL_USE_ONLY",
]);

export const premiumContentListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().min(1).max(128).optional(),
  type: premiumContentTypeSchema.optional(),
  publicationStatus: publicationStatusSchema.optional(),
  sortBy: z
    .enum(["title", "publishedAt", "createdAt", "updatedAt"])
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export const hcpPremiumContentListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(9),
  q: z.string().trim().min(1).max(128).optional(),
  therapeuticArea: z.string().trim().min(1).max(255).optional(),
  type: premiumContentTypeSchema.optional(),
  year: z.coerce.number().int().min(1900).max(3000).optional(),
  sort: z.enum(["newest", "oldest", "title"]).default("newest"),
});

const premiumContentBasePayloadSchema = z.object({
  type: premiumContentTypeSchema,
  title: z.string().trim().min(1).max(255),
  author: z.string().trim().min(1).max(160).nullable().optional(),
  thumbnailUrl: z.string().trim().min(1).nullable().optional(),
  thumbnailPublicId: z.string().trim().min(1).nullable().optional(),
  content: z.string().trim().min(1).nullable().optional(),
  /** Plain-text notes shown in the detail page's "Information" section. */
  information: z.string().trim().min(1).max(10000).nullable().optional(),
  videoUrl: z
    .string()
    .trim()
    .min(1)
    .refine((value) => parseVideoUrl(value) !== null, VIDEO_URL_REQUIREMENT)
    .nullable()
    .optional(),
  videoPublicId: z.string().trim().min(1).nullable().optional(),
  shortDescription: z.string().trim().min(1).nullable().optional(),
  durationMinutes: z.coerce.number().int().min(1).nullable().optional(),
  readingTimeMinutes: z.coerce.number().int().min(1).nullable().optional(),
  accessType: premiumContentAccessTypeSchema.nullable().optional(),
  contentOwner: z.string().trim().min(1).max(160).nullable().optional(),
  copyrightStatus: premiumContentCopyrightStatusSchema.nullable().optional(),
  lastReviewed: isoDateStringSchema.nullable().optional(),
  source: z.string().trim().min(1).max(255).nullable().optional(),
  publicationStatus: publicationStatusSchema.optional(),
});

function requirePublishFields(
  value: {
    type?: "ARTICLE" | "VIDEO";
    thumbnailUrl?: string | null;
    content?: string | null;
    videoUrl?: string | null;
    shortDescription?: string | null;
    durationMinutes?: number | null;
    readingTimeMinutes?: number | null;
    accessType?: string | null;
    contentOwner?: string | null;
    copyrightStatus?: string | null;
    lastReviewed?: string | null;
    source?: string | null;
  },
  context: z.RefinementCtx,
) {
  const commonFields = [
    ["thumbnailUrl", value.thumbnailUrl, "Thumbnail is required to publish."],
    ["accessType", value.accessType, "Access type is required to publish."],
    [
      "contentOwner",
      value.contentOwner,
      "Content owner is required to publish.",
    ],
    [
      "copyrightStatus",
      value.copyrightStatus,
      "Copyright status is required to publish.",
    ],
    [
      "lastReviewed",
      value.lastReviewed,
      "Last reviewed date is required to publish.",
    ],
    ["source", value.source, "Source is required to publish."],
  ] as const;

  const typeFields =
    value.type === "VIDEO"
      ? ([
          ["videoUrl", value.videoUrl, "Video is required to publish."],
          [
            "shortDescription",
            value.shortDescription,
            "Short description is required to publish.",
          ],
          [
            "durationMinutes",
            value.durationMinutes,
            "Video duration is required to publish.",
          ],
        ] as const)
      : ([
          ["content", value.content, "Content is required to publish."],
          [
            "readingTimeMinutes",
            value.readingTimeMinutes,
            "Estimated reading time is required to publish.",
          ],
        ] as const);

  for (const [path, fieldValue, message] of [
    ...commonFields,
    ...typeFields,
  ]) {
    if (!fieldValue) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: [path],
        message,
      });
    }
  }
}

export const createPremiumContentRequestSchema =
  premiumContentBasePayloadSchema.superRefine((value, context) => {
    if (value.publicationStatus === "PUBLISHED") {
      requirePublishFields(value, context);
    }
  });

export const updatePremiumContentRequestSchema = premiumContentBasePayloadSchema
  .partial()
  .extend({
    expectedUpdatedAt: isoDateStringSchema.optional(),
  })
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one field is required",
  );

export const publishPremiumContentRequestSchema =
  premiumContentBasePayloadSchema.extend({
    expectedUpdatedAt: isoDateStringSchema.optional(),
  });

export const premiumContentDtoSchema = z.object({
  id: z.string(),
  type: premiumContentTypeSchema,
  title: z.string(),
  /** Immutable share slug: `<slugified-title>-<unix-seconds>`. */
  slug: z.string(),
  author: z.string().nullable(),
  thumbnailUrl: z.string().nullable(),
  thumbnailPublicId: z.string().nullable(),
  content: z.string().nullable(),
  information: z.string().nullable(),
  videoUrl: z.string().nullable(),
  videoPublicId: z.string().nullable(),
  shortDescription: z.string().nullable(),
  durationMinutes: z.number().int().nullable(),
  readingTimeMinutes: z.number().int().nullable(),
  accessType: premiumContentAccessTypeSchema.nullable(),
  contentOwner: z.string().nullable(),
  copyrightStatus: premiumContentCopyrightStatusSchema.nullable(),
  lastReviewed: isoDateStringSchema.nullable(),
  source: z.string().nullable(),
  publicationStatus: publicationStatusSchema,
  publishedAt: isoDateStringSchema.nullable(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
  deletedAt: isoDateStringSchema.nullable(),
});

export const premiumContentListItemDtoSchema = premiumContentDtoSchema.omit({
  content: true,
  information: true,
  videoUrl: true,
  videoPublicId: true,
});

export const premiumContentListResponseSchema = z.object({
  data: z.array(premiumContentListItemDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

export const hcpPremiumContentListResponseSchema =
  premiumContentListResponseSchema.extend({
    filters: z.object({
      therapeuticAreas: z.array(z.string()),
      years: z.array(z.number().int()),
    }),
  });

export const premiumContentApi = makeApi([
  {
    method: "get",
    path: "/api/v1/hcp/premium-contents/:id",
    alias: "getHcpPremiumContent",
    parameters: [
      { name: "id", type: "Path", schema: premiumContentIdParamSchema },
    ],
    response: dataResponseSchema(premiumContentDtoSchema),
  },
  {
    method: "get",
    path: "/api/v1/admin/premium-contents",
    alias: "listPremiumContents",
    parameters: [
      { name: "query", type: "Query", schema: premiumContentListQuerySchema },
    ],
    response: premiumContentListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/hcp/premium-contents",
    alias: "listHcpPremiumContents",
    parameters: [
      {
        name: "query",
        type: "Query",
        schema: hcpPremiumContentListQuerySchema,
      },
    ],
    response: hcpPremiumContentListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/admin/premium-contents/:id",
    alias: "getPremiumContent",
    response: dataResponseSchema(premiumContentDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/premium-contents",
    alias: "createPremiumContent",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: createPremiumContentRequestSchema,
      },
    ],
    response: dataResponseSchema(premiumContentDtoSchema),
  },
  {
    method: "put",
    path: "/api/v1/admin/premium-contents/:id",
    alias: "updatePremiumContent",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: updatePremiumContentRequestSchema,
      },
    ],
    response: dataResponseSchema(premiumContentDtoSchema),
  },
  {
    method: "patch",
    path: "/api/v1/admin/premium-contents/:id",
    alias: "patchPremiumContent",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: updatePremiumContentRequestSchema,
      },
    ],
    response: dataResponseSchema(premiumContentDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/premium-contents/:id/publish",
    alias: "publishPremiumContent",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: publishPremiumContentRequestSchema,
      },
    ],
    response: dataResponseSchema(premiumContentDtoSchema),
  },
  {
    method: "delete",
    path: "/api/v1/admin/premium-contents/:id",
    alias: "deletePremiumContent",
    response: dataResponseSchema(premiumContentDtoSchema),
  },
]);

export type PremiumContentType = z.infer<typeof premiumContentTypeSchema>;
export type PremiumContentAccessType = z.infer<
  typeof premiumContentAccessTypeSchema
>;
export type PremiumContentCopyrightStatus = z.infer<
  typeof premiumContentCopyrightStatusSchema
>;
export type CreatePremiumContentRequest = z.infer<
  typeof createPremiumContentRequestSchema
>;
export type UpdatePremiumContentRequest = z.infer<
  typeof updatePremiumContentRequestSchema
>;
export type PublishPremiumContentRequest = z.infer<
  typeof publishPremiumContentRequestSchema
>;
export type PremiumContentListQuery = z.infer<
  typeof premiumContentListQuerySchema
>;
export type HcpPremiumContentListQuery = z.infer<
  typeof hcpPremiumContentListQuerySchema
>;
export type PremiumContentDto = z.infer<typeof premiumContentDtoSchema>;
export type PremiumContentListItemDto = z.infer<
  typeof premiumContentListItemDtoSchema
>;
export type PremiumContentListResponse = z.infer<
  typeof premiumContentListResponseSchema
>;
export type HcpPremiumContentListResponse = z.infer<
  typeof hcpPremiumContentListResponseSchema
>;
