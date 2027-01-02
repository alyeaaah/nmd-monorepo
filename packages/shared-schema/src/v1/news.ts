import { makeApi, makeEndpoint } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";
import {
  newsCategoryDtoSchema,
  newsCategoryIdParamSchema,
  newsCategoryOptionDtoSchema,
} from "./news-categories";
import { publicationStatusSchema } from "./products";
import { newsAuthorIdSchema, publicNewsAuthorSchema, newsAuthorDtoSchema } from "./news-authors";

import { newsTopicIdsSchema, publicNewsTopicSchema } from "./news-topics";
import { newsVideoDraftSchema } from "./news-video";

const MAX_NEWS_ID = "9223372036854775807";

/** Numeric reader routes are always PostgreSQL bigint IDs, including leading zero aliases. */
export function normalizeNewsId(value: string): string | null {
  if (!/^\d+$/.test(value)) return null;
  const normalized = value.replace(/^0+(?=\d)/, "");
  if (normalized.length > MAX_NEWS_ID.length ||
      (normalized.length === MAX_NEWS_ID.length && normalized > MAX_NEWS_ID)) return null;
  return normalized;
}

export const newsIdParamSchema = z.string().refine(
  value => normalizeNewsId(value) !== null, "Expected a nonnegative PostgreSQL bigint id"
);

/** Existing nonnumeric slugs may predate the normalized canonical rule. */
export const newsSlugLookupSchema = z.string().min(1).max(512)
  .refine(value => value !== "." && value !== ".." && !/^\d+$/.test(value) &&
    !/[\\/\u0000-\u001f\u007f]/.test(value), "Expected a nonnumeric article slug");

export const newsPublicSlugSchema = z.string().min(1).max(180)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Expected an article slug")
  .refine(value => !/^\d+$/.test(value), "Numeric segments are reserved for article IDs");

/** One canonical path, including a safe ID fallback for stale legacy slugs. */
export function newsArticlePath(article: { id: string; slug?: string | null }): string {
  const slug = newsPublicSlugSchema.safeParse(article.slug);
  return `/news/${encodeURIComponent(slug.success ? slug.data : article.id)}`;
}

export const newsReviewStateSchema = z.enum(["DRAFT", "SUBMITTED", "RETURNED", "APPROVED"]);
export type NewsReviewState = z.infer<typeof newsReviewStateSchema>;
const secureImageUrl = z.string().url().refine(value => value.startsWith("https://"), "Use an HTTPS image URL");
/** Legacy snapshots may omit registry identity and position. New writes
 * normalize both after validating the exact verified asset in the database. */
export const newsGalleryEntrySchema = z.object({
  assetId: z.string().uuid().optional(),
  position: z.number().int().min(0).max(49).optional(),
  url: secureImageUrl,
  altText: z.string().trim().min(1).max(300),
  caption: z.string().trim().min(1).max(600),
  credit: z.string().trim().min(1).max(300),
}).strict();
export const newsGallerySchema = z.array(newsGalleryEntrySchema).max(50);
export type NewsGalleryEntry = z.infer<typeof newsGalleryEntrySchema>;
/** Array order is authoritative. A supplied position must match its
 * zero-based index; omitting all positions supports existing URL clients. */
export const newsGalleryInputSchema = newsGallerySchema.superRefine((entries, context) => {
  const explicit = entries.some(entry => entry.position !== undefined);
  entries.forEach((entry, index) => {
    if (explicit && entry.position !== index) context.addIssue({
      code: z.ZodIssueCode.custom, path: [index, "position"],
      message: "Gallery positions must be unique, contiguous and match array order (starting at zero).",
    });
    if (!isMeaningfulCoverAltText(entry.altText)) context.addIssue({
      code: z.ZodIssueCode.custom, path: [index, "altText"], message: "Enter a meaningful image description.",
    });
    if (!isMeaningfulCoverAltText(entry.credit)) context.addIssue({
      code: z.ZodIssueCode.custom, path: [index, "credit"], message: "Enter a meaningful image credit.",
    });
  });
});
export const breakingPlacementVersionSchema = z.number().int().min(0).max(2147483646);
export const breakingPlacementLabelSchema = z.string().trim().min(1).max(80)
  .refine(value => !/[\u0000-\u001f\u007f]/.test(value), "Label must be a single line");
export const breakingPlacementInputSchema = z.object({
  newsId: newsIdParamSchema,
  label: breakingPlacementLabelSchema,
  startsAt: z.string().datetime({ offset: false }),
  expiresAt: z.string().datetime({ offset: false }),
}).strict();
export const setBreakingPlacementSchema = breakingPlacementInputSchema.extend({
  expectedVersion: breakingPlacementVersionSchema,
}).strict().refine(value => Date.parse(value.startsAt) < Date.parse(value.expiresAt), {
  path: ["expiresAt"], message: "Expiry must follow the start time",
});
export const clearBreakingPlacementSchema = z.object({ expectedVersion: breakingPlacementVersionSchema }).strict();
export const breakingPlacementStateSchema = z.object({
  version: z.number().int().nonnegative(),
  placement: breakingPlacementInputSchema.nullable(),
  updatedAt: isoDateStringSchema,
}).strict();
export const publicBreakingPlacementSchema = breakingPlacementInputSchema.extend({
  title: z.string(),
  slug: z.string().nullable(),
}).strict();
export type SetBreakingPlacementRequest = z.infer<typeof setBreakingPlacementSchema>;
export type BreakingPlacementState = z.infer<typeof breakingPlacementStateSchema>;
export type PublicBreakingPlacement = z.infer<typeof publicBreakingPlacementSchema>;

export const newsRevisionTargetSchema = z.object({
  newsId: newsIdParamSchema,
  version: z.number().int().positive().max(2147483647),
}).strict();
export const newsReleaseScheduleSchema = z.object({
  scheduledFor: z.string().datetime({ offset: false }),
  sourceTimeZone: z.string().trim().min(1).max(100).refine(value => {
    try { new Intl.DateTimeFormat("en", { timeZone: value }); return !/^[+-]/.test(value); }
    catch { return false; }
  }, "Expected an IANA time zone"),
}).strict();
export type NewsReleaseSchedule = z.infer<typeof newsReleaseScheduleSchema>;
export const newsScheduledReleaseSchema = newsReleaseScheduleSchema.extend({
  id: z.string().uuid(),
  newsId: newsIdParamSchema,
  version: z.number().int().positive(),
  state: z.enum(["PENDING", "CANCELLED", "FAILED", "COMPLETED"]),
  attempts: z.number().int().nonnegative(),
  approvingEditor: z.string().nullable(),
  approvedAt: isoDateStringSchema,
  finishedAt: isoDateStringSchema.nullable(),
  resultCode: z.string().nullable(),
}).strict();
export type NewsScheduledRelease = z.infer<typeof newsScheduledReleaseSchema>;
export const cancelNewsScheduleSchema = newsRevisionTargetSchema.extend({
  scheduleId: z.string().uuid(),
}).strict();
export const approveNewsRevisionSchema = newsRevisionTargetSchema.extend({
  /** Explicit acknowledgement by the authenticated reviewer; not authorization by itself. */
  aiEvidenceReviewed: z.literal(true).optional(),
}).strict();
export const approveScheduledNewsSchema = approveNewsRevisionSchema.extend({ schedule: newsReleaseScheduleSchema }).strict();
export const returnNewsRevisionSchema = newsRevisionTargetSchema.extend({
  reason: z.string().trim().min(1).max(2000),
});
export const newsReviewCountsSchema = z.object({
  DRAFT: z.number().int().nonnegative(),
  SUBMITTED: z.number().int().nonnegative(),
  RETURNED: z.number().int().nonnegative(),
  APPROVED: z.number().int().nonnegative(),
});

export const newsListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().min(1).max(128).optional(),
  categoryId: newsCategoryIdParamSchema.optional(),
  publicationStatus: publicationStatusSchema.optional(),
  reviewState: newsReviewStateSchema.optional(),
  /** Only items created at or after this time (dashboard date range). */
  createdFrom: isoDateStringSchema.optional(),
  sortBy: z
    .enum(["title", "publishedAt", "createdAt", "updatedAt"])
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

// Public full-text search bounds offset and operator-controlled query work.
export const PUBLIC_NEWS_SEARCH_MAX_PAGE=10_000;
export const publicNewsListQuerySchema = newsListQuerySchema.extend({
  mediaFormat: z.enum(["gallery"]).optional(),
}).refine(value => !value.q || !value.mediaFormat, {
  path: ["mediaFormat"], message: "Search and media format cannot be combined",
}).refine(
  value => (!value.q && !value.mediaFormat) || value.page <= PUBLIC_NEWS_SEARCH_MAX_PAGE,
  {path:["page"],message:"Search and visual format pages are limited to 10000"},
);

/** A descriptive alt cannot be blank or punctuation-only. Editors still
 * review whether its wording accurately describes the selected image. */
export function isMeaningfulCoverAltText(value: string | null | undefined): boolean {
  return typeof value === "string" && /[\p{L}\p{N}]/u.test(value.trim());
}

const optionalCoverText = z.string().trim().max(300).transform(value => value || null).nullable().optional();

const newsBasePayloadSchema = z.object({
  categoryId: newsCategoryIdParamSchema.nullable().optional(),
  title: z.string().trim().min(1).max(255),
  author: z.string().trim().min(1).max(120).nullable().optional(),
  authorProfileId: newsAuthorIdSchema.nullable().optional(),
  topicIds: newsTopicIdsSchema.optional(),
  thumbnailUrl: z.string().trim().min(1).nullable().optional(),
  thumbnailPublicId: z.string().trim().min(1).nullable().optional(),
  thumbnailAltText: optionalCoverText,
  thumbnailCredit: optionalCoverText,
  gallery: newsGalleryInputSchema.optional(),
  video: newsVideoDraftSchema.nullable().optional(),
  content: z.string().trim().min(1).nullable().optional(),
  metaDescription: z.string().trim().min(1).max(300).nullable().optional(),
  materialCorrection: z.boolean().optional(),
  correctionNote: z.string().trim().max(2000).nullable().optional(),
  slug: z.string().trim().min(1).max(512).nullable().optional(),
  publicationStatus: publicationStatusSchema.optional(),
});

function requirePublishFields(
  value: {
    categoryId?: string | null;
    author?: string | null;
    thumbnailUrl?: string | null;
    content?: string | null;
    gallery?: NewsGalleryEntry[];
  },
  context: z.RefinementCtx,
) {
  const requiredFields = [
    ["categoryId", value.categoryId, "Category is required to publish."],
    ["author", value.author, "Author is required to publish."],
    ["thumbnailUrl", value.thumbnailUrl, "Thumbnail is required to publish."],
    ["content", value.content || value.gallery?.length, "Content or a complete photo gallery is required to publish."],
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
    /** Deprecated status fields are rejected by the API; save a draft without
     * changing public visibility. Withdrawal and publication are explicit actions. */
    publicationStatus: publicationStatusSchema.optional(),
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
    thumbnailAltText: z.string().trim().max(300).refine(isMeaningfulCoverAltText, "Cover image alt text is required to publish."),
    thumbnailCredit: optionalCoverText,
    expectedUpdatedAt: isoDateStringSchema.optional(),
  });

/** Approved public snapshot for a staff-only editorial comparison. */
export const newsReviewSnapshotSchema = z.object({
  version: z.number().int().positive(),
  title: z.string(),
  author: z.string().nullable(),
  authorProfile: newsAuthorDtoSchema.nullable().optional(),
  topics: z.array(publicNewsTopicSchema).optional(),
  topicIds: newsTopicIdsSchema.optional(),
  category: z.object({ id: z.string(), name: z.string() }).nullable(),
  thumbnailUrl: z.string().nullable(),
  thumbnailAltText: z.string().nullable(),
  thumbnailCredit: z.string().nullable().optional(),
  content: z.string().nullable(),
  metaDescription: z.string().nullable(),
  // Optional for compatibility with pre-correction snapshots; new responses always project these.
  materialCorrection: z.boolean().optional(),
  correctionNote: z.string().nullable().optional(),
  gallery: newsGallerySchema,
  video: newsVideoDraftSchema.nullable().optional(),
});
export type NewsReviewSnapshot = z.infer<typeof newsReviewSnapshotSchema>;

/** Exact saved revision, staff-only; never emitted by a public endpoint. */
export const newsPreviewIdParamSchema = z.string().regex(/^[1-9][0-9]{0,18}$/)
  .refine(value => value.length < 19 || value <= "9223372036854775807", "Invalid story id");
export const newsPreviewVersionParamSchema = z.string().regex(/^[1-9][0-9]{0,9}$/)
  .refine(value => Number(value) <= 2147483647, "Invalid revision version");
/** Staff-only accepted generation provenance, intentionally excludes raw suggestions. */
export const newsAiAssistanceSchema = z.object({
  generationId: z.string().uuid(),
  requesterId: z.string().uuid().nullable(),
  baseVersion: z.number().int().positive(),
  acceptedVersion: z.number().int().positive(),
  provider: z.string(),
  model: z.string(),
  templateVersion: z.string(),
  requestId: z.string(),
  acceptedAt: isoDateStringSchema,
});
export type NewsAiAssistance = z.infer<typeof newsAiAssistanceSchema>;

/** Private, bounded source evidence tied to the exact saved revision. */
export const newsAiSourceContextSchema=z.object({
  generationId:z.string().uuid(),acceptedVersion:z.number().int().positive(),
  acceptedFields:z.array(z.enum(["title","summary","body"])),
  sourceReferences:z.array(z.object({id:z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),excerpt:z.string().max(6000)})).max(8),
  acceptedValues:z.object({title:z.string().optional(),summary:z.string().optional(),body:z.string().optional()}).optional(),
  requesterName:z.string().nullable().optional(),
});
export type NewsAiSourceContext=z.infer<typeof newsAiSourceContextSchema>;

export const newsRevisionPreviewSchema = newsReviewSnapshotSchema.extend({
  newsId: newsPreviewIdParamSchema,
  aiAssistance: z.array(newsAiAssistanceSchema).optional(),
  aiSourceContext: z.array(newsAiSourceContextSchema).optional(),
  submittedBy: z.object({id:z.string().uuid().nullable(),name:z.string().nullable(),at:isoDateStringSchema}).nullable().optional(),
  reviewState: newsReviewStateSchema,
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
});
export type NewsRevisionPreview = z.infer<typeof newsRevisionPreviewSchema>;
export const newsRevisionPreviewEndpoint = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/news/:id/revisions/:version/preview",
  alias: "previewNewsRevision",
  parameters: [
    { name: "id", type: "Path", schema: newsPreviewIdParamSchema },
    { name: "version", type: "Path", schema: newsPreviewVersionParamSchema },
  ],
  response: dataResponseSchema(newsRevisionPreviewSchema),
});

/** Private audit history: never used by public news DTOs. The cursor is a story-scoped event id. */
export const newsPublicationEventKindSchema = z.enum([
  "SUBMITTED", "RETURNED", "APPROVED", "CORRECTION", "WITHDRAWN", "RELEASED", "REPUBLISHED",
  "AI_GENERATION_REQUESTED", "AI_GENERATED", "AI_SUGGESTION_ACCEPTED",
]);
export const newsHistoryQuerySchema = z.object({
  cursor: newsPreviewIdParamSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict();
export type NewsHistoryQuery = z.infer<typeof newsHistoryQuerySchema>;
export const newsPublicationEventSchema = z.object({
  id: newsPreviewIdParamSchema,
  version: z.number().int().positive(),
  kind: newsPublicationEventKindSchema,
  actorKind: z.enum(["HUMAN_REVIEWER", "STAFF_ACCOUNT", "UNKNOWN", "SCHEDULER"]),
  actorId: z.string().uuid().nullable(),
  actorName: z.string().nullable(),
  feedback: z.string().nullable(),
  occurredAt: isoDateStringSchema,
  aiAssistance: z.array(newsAiAssistanceSchema).optional(),
  aiGenerationId: z.string().uuid().optional(),
  aiEvidenceReviewed:z.boolean().optional(),
});
export const newsHistoryResponseSchema = z.object({
  data: z.array(newsPublicationEventSchema),
  nextCursor: newsPreviewIdParamSchema.nullable(),
});
export type NewsHistoryResponse = z.infer<typeof newsHistoryResponseSchema>;
export const newsHistoryEndpoint = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/news/:id/history",
  alias: "getNewsHistory",
  parameters: [
    { name: "id", type: "Path", schema: newsPreviewIdParamSchema },
    { name: "cursor", type: "Query", schema: newsHistoryQuerySchema.shape.cursor },
    { name: "limit", type: "Query", schema: newsHistoryQuerySchema.shape.limit },
  ],
  response: newsHistoryResponseSchema,
});

export const publishedCorrectionSchema = z.object({
  note: z.string(),
  publishedAt: isoDateStringSchema,
});
export type PublishedCorrection = z.infer<typeof publishedCorrectionSchema>;

/** Reader-safe disclosure, projected only from the approved live revision. */
export const newsAiDisclosureSchema=z.object({label:z.literal("AI-assisted"),contributor:z.literal("NMDC AI Desk")}).strict();
export const newsAiDisclosure={label:"AI-assisted",contributor:"NMDC AI Desk"} as const;
export const newsDtoSchema = z.object({
  aiAssisted:z.literal(true).optional(), // staff working revision only
  aiDisclosure:newsAiDisclosureSchema.optional(), // public approved revision only
  id: z.string(),
  revisionVersion: z.number().int().positive().optional(),
  reviewState: newsReviewStateSchema.optional(),
  reviewReason: z.string().nullable().optional(),
  /** Omitted from public and list responses. Null explicitly means no published copy. */
  liveSnapshot: newsReviewSnapshotSchema.nullable().optional(),
  categoryId: z.string().nullable(),
  category: newsCategoryDtoSchema.nullable(),
  title: z.string(),
  author: z.string().nullable(),
  publicAuthor: publicNewsAuthorSchema.optional(),
  authorProfile: newsAuthorDtoSchema.nullable().optional(),
  topics: z.array(publicNewsTopicSchema).optional(),
  topicIds: newsTopicIdsSchema.optional(),
  thumbnailUrl: z.string().nullable(),
  thumbnailAltText: z.string().nullable().optional(),
  thumbnailCredit: z.string().nullable().optional(),
  gallery: newsGallerySchema.optional(),
  video: newsVideoDraftSchema.nullable().optional(),
  thumbnailPublicId: z.string().nullable(),
  content: z.string().nullable(),
  metaDescription: z.string().nullable(),
  materialCorrection: z.boolean().optional(),
  correctionNote: z.string().nullable().optional(),
  /** Public detail only: previously released material notes, never staff feedback. */
  publishedCorrections: z.array(publishedCorrectionSchema).optional(),
  slug: z.string().nullable(),
  publicationStatus: publicationStatusSchema,
  publishedAt: isoDateStringSchema.nullable(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
  deletedAt: isoDateStringSchema.nullable(),
});

export const setHomepageLeadRequestSchema = z.object({ newsId: newsIdParamSchema }).strict().refine(
  ({ newsId }) => { const id = normalizeNewsId(newsId); return id !== null && id !== "0"; },
  { path: ["newsId"], message: "Expected a positive PostgreSQL bigint id" },
);
export const homepageLeadResponseSchema = dataResponseSchema(newsDtoSchema.nullable());

/** Pin both revisions: a newer saved draft or a new live version invalidates the action. */
export const withdrawNewsRequestSchema = z.object({
  newsId: newsPreviewIdParamSchema,
  expectedRevisionVersion: z.number().int().positive().max(2147483647),
  expectedLiveRevisionVersion: z.number().int().positive().max(2147483647),
}).strict();
export type WithdrawNewsRequest = z.infer<typeof withdrawNewsRequestSchema>;
export const newsWithdrawalEndpoint = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/news/:id/withdraw",
  alias: "withdrawNews",
  parameters: [
    { name: "id", type: "Path", schema: newsPreviewIdParamSchema },
    { name: "body", type: "Body", schema: withdrawNewsRequestSchema },
  ],
  // Withdrawal commits before the cache call; a failed purge is not a
  // failed withdrawal. Report the separate outcome to the editor.
  response: dataResponseSchema(newsDtoSchema).extend({
    publicCacheRefresh: z.enum(["revalidated", "failed", "not_configured"]),
  }),
});

/** Maximum UTF-16 code units; keep the last Unicode character intact. */
export const NEWS_EXCERPT_MAX_LENGTH = 320;
export function boundNewsExcerpt(text: string): string {
  const normalized = text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return normalized.slice(0, NEWS_EXCERPT_MAX_LENGTH).replace(/[\uD800-\uDBFF]$/, "").trimEnd();
}

export const newsListItemDtoSchema = z.object({
  /** Only from the approved public live revision; ordinary covers are not galleries. */
  hasGallery: z.boolean().optional(),
  /** Staff queue only; never emitted by public list projections. */
  scheduledRelease: newsScheduledReleaseSchema.optional(),
  aiDisclosure:newsAiDisclosureSchema.optional(),
  id: z.string(),
  revisionVersion: z.number().int().positive().optional(),
  reviewState: newsReviewStateSchema.optional(),
  categoryId: z.string().nullable(),
  category: newsCategoryOptionDtoSchema.nullable(),
  title: z.string(),
  author: z.string().nullable(),
  publicAuthor: publicNewsAuthorSchema.optional(),
  authorProfile: newsAuthorDtoSchema.nullable().optional(),
  topics: z.array(publicNewsTopicSchema).optional(),
  topicIds: newsTopicIdsSchema.optional(),
  excerpt: z.string().max(NEWS_EXCERPT_MAX_LENGTH),
  thumbnailUrl: z.string().nullable(),
  thumbnailAltText: z.string().nullable().optional(),
  thumbnailCredit: z.string().nullable().optional(),
  metaDescription: z.string().nullable(),
  slug: z.string().nullable(),
  publicationStatus: publicationStatusSchema,
  publishedAt: isoDateStringSchema.nullable(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
  deletedAt: isoDateStringSchema.nullable(),
});

export const publicNewsAuthorArchiveSchema = z.object({
  author: publicNewsAuthorSchema,
  data: z.array(newsListItemDtoSchema),
  meta: z.object({page:z.number().int().positive(),pageSize:z.number().int().positive(),total:z.number().int().nonnegative()}),
}).strict();
export type PublicNewsAuthorArchive = z.infer<typeof publicNewsAuthorArchiveSchema>;

export const publicNewsTopicArchiveSchema = z.object({
  topic:publicNewsTopicSchema,
  data:z.array(newsListItemDtoSchema),
  meta:z.object({page:z.number().int().positive(),pageSize:z.number().int().positive(),total:z.number().int().nonnegative()}),
}).strict();
export type PublicNewsTopicArchive=z.infer<typeof publicNewsTopicArchiveSchema>;

export const newsListResponseSchema = z.object({
  data: z.array(newsListItemDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
    reviewCounts: newsReviewCountsSchema.optional(),
  }),
});

export const newsSuggestionFieldSchema=z.enum(["title","summary","body"]);
export const newsSuggestionFieldsSchema=z.array(newsSuggestionFieldSchema).min(1).max(3)
  .refine(values=>new Set(values).size===values.length,"Choose distinct fields");
const newsSuggestionSourceIdSchema=z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
export const newsSuggestionSourceSchema=z.object({
  id:newsSuggestionSourceIdSchema,excerpt:z.string().trim().min(1).max(6000),
}).strict();
export const generateNewsSuggestionSchema=z.object({
  baseVersion:z.number().int().positive().max(2147483647),
  requestId:z.string().uuid(),
  brief:z.string().trim().min(1).max(4000),
  sources:z.array(newsSuggestionSourceSchema).max(8).refine(values=>new Set(values.map(v=>v.id)).size===values.length,"Choose distinct sources"),
  fields:newsSuggestionFieldsSchema,
}).strict();
export type GenerateNewsSuggestion=z.infer<typeof generateNewsSuggestionSchema>;
export const newsSuggestionDraftSchema=z.object({
  title:z.string().min(1).max(200).optional(),
  summary:z.string().min(1).max(300).optional(),
  body:z.string().min(1).max(16000).optional(),
  sourceIds:z.array(newsSuggestionSourceIdSchema).max(8),
}).strict();
export const newsSuggestionDataSchema=z.object({
  suggestionId:z.string().uuid(),newsId:newsIdParamSchema,baseVersion:z.number().int().positive(),
  expiresAt:isoDateStringSchema,draft:newsSuggestionDraftSchema,
  sourceReferences:z.array(newsSuggestionSourceSchema).max(8),
  review:z.object({requiresFactCheck:z.literal(true),missingReferences:z.boolean()}),
}).strict();
export type NewsSuggestionData=z.infer<typeof newsSuggestionDataSchema>;
export const applyNewsSuggestionSchema=z.object({
  expectedRevisionVersion:z.number().int().positive().max(2147483647),
  fields:newsSuggestionFieldsSchema,
}).strict();
export type ApplyNewsSuggestion=z.infer<typeof applyNewsSuggestionSchema>;
export const newsSuggestionAppliedSchema=z.object({
  suggestionId:z.string().uuid(),newsId:newsIdParamSchema,revisionVersion:z.number().int().positive(),
  alreadyApplied:z.boolean(),
}).strict();
export const newsSuggestionDiscardedSchema=z.object({suggestionId:z.string().uuid(),status:z.literal("discarded")});
const suggestionIdParam={name:"suggestionId",type:"Path",schema:z.string().uuid()} as const;
const suggestionNewsIdParam={name:"id",type:"Path",schema:newsIdParamSchema} as const;

export const newsSuggestionApi = makeApi([
  {method:"post",path:"/api/v1/admin/news/:id/suggestions",alias:"generateNewsSuggestion",
    parameters:[suggestionNewsIdParam,{name:"body",type:"Body",schema:generateNewsSuggestionSchema}],
    response:dataResponseSchema(newsSuggestionDataSchema)},
  {method:"get",path:"/api/v1/admin/news/:id/suggestions/:suggestionId",alias:"previewNewsSuggestion",
    parameters:[suggestionNewsIdParam,suggestionIdParam],response:dataResponseSchema(newsSuggestionDataSchema)},
  {method:"post",path:"/api/v1/admin/news/:id/suggestions/:suggestionId/apply",alias:"applyNewsSuggestion",
    parameters:[suggestionNewsIdParam,suggestionIdParam,{name:"body",type:"Body",schema:applyNewsSuggestionSchema}],
    response:dataResponseSchema(newsSuggestionAppliedSchema)},
  {method:"delete",path:"/api/v1/admin/news/:id/suggestions/:suggestionId",alias:"discardNewsSuggestion",
    parameters:[suggestionNewsIdParam,suggestionIdParam],response:dataResponseSchema(newsSuggestionDiscardedSchema)},
]);

export const newsSchedulingApi = makeApi([
  {
    method: "post",
    path: "/api/v1/admin/news/:id/schedule",
    alias: "approveScheduledNews",
    parameters: [{ name: "body", type: "Body", schema: approveScheduledNewsSchema }],
    response: dataResponseSchema(newsDtoSchema),
  },
  {
    method: "get",
    path: "/api/v1/admin/news/:id/schedule",
    alias: "getNewsSchedule",
    response: dataResponseSchema(newsScheduledReleaseSchema.nullable()),
  },
  {
    method: "post",
    path: "/api/v1/admin/news/:id/schedule/cancel",
    alias: "cancelNewsSchedule",
    parameters: [{ name: "body", type: "Body", schema: cancelNewsScheduleSchema }],
    response: dataResponseSchema(newsScheduledReleaseSchema),
  },
]);

export const newsBreakingPlacementApi = makeApi([
  { method: "get", path: "/api/v1/admin/news/breaking", alias: "getBreakingPlacement",
    response: dataResponseSchema(breakingPlacementStateSchema) },
  { method: "put", path: "/api/v1/admin/news/breaking", alias: "setBreakingPlacement",
    parameters: [{ name: "body", type: "Body", schema: setBreakingPlacementSchema }],
    response: dataResponseSchema(breakingPlacementStateSchema) },
  { method: "post", path: "/api/v1/admin/news/breaking/clear", alias: "clearBreakingPlacement",
    parameters: [{ name: "body", type: "Body", schema: clearBreakingPlacementSchema }],
    response: dataResponseSchema(breakingPlacementStateSchema) },
]);
export const publicBreakingPlacementApi = makeApi([
  { method: "get", path: "/api/v1/public/news/breaking", alias: "getPublicBreakingPlacement",
    response: dataResponseSchema(publicBreakingPlacementSchema.nullable()) },
]);

export const newsApi = makeApi([
  {
    method: "post",
    path: "/api/v1/admin/news/:id/submit",
    alias: "submitNewsRevision",
    parameters: [{ name: "body", type: "Body", schema: newsRevisionTargetSchema }],
    response: dataResponseSchema(newsDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/news/:id/return",
    alias: "returnNewsRevision",
    parameters: [{ name: "body", type: "Body", schema: returnNewsRevisionSchema }],
    response: dataResponseSchema(newsDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/news/:id/approve",
    alias: "approveNewsRevision",
    parameters: [{ name: "body", type: "Body", schema: approveNewsRevisionSchema }],
    response: dataResponseSchema(newsDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/news/lead",
    alias: "setHomepageLead",
    parameters: [{ name: "body", type: "Body", schema: setHomepageLeadRequestSchema }],
    response: homepageLeadResponseSchema,
  },
  {
    method: "delete",
    path: "/api/v1/admin/news/lead",
    alias: "clearHomepageLead",
    response: homepageLeadResponseSchema,
  },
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
  newsRevisionPreviewEndpoint,
  newsHistoryEndpoint,
  newsWithdrawalEndpoint,
  ...newsSuggestionApi,
  ...newsSchedulingApi,
]);

export const publicNewsApi = makeApi([
  {
    method: "get",
    path: "/api/v1/public/news/lead",
    alias: "getPublicHomepageLead",
    response: homepageLeadResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/public/news",
    alias: "listPublicNews",
    parameters: [{ name: "query", type: "Query", schema: publicNewsListQuerySchema }],
    response: newsListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/public/news/slug/:slug",
    alias: "getPublicNewsBySlug",
    parameters: [{ name: "slug", type: "Path", schema: newsSlugLookupSchema }],
    response: dataResponseSchema(newsDtoSchema),
  },
  {
    method: "get",
    path: "/api/v1/public/news/:id",
    alias: "getPublicNews",
    parameters: [{ name: "id", type: "Path", schema: newsIdParamSchema }],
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
export type SetHomepageLeadRequest = z.infer<typeof setHomepageLeadRequestSchema>;
