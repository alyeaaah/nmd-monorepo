import { z } from "zod";
import {
  createNewsRequestSchema,
  decodeStoredRichText,
  isMeaningfulCoverAltText,
  newsGallerySchema,
  newsCategoryIdParamSchema,
  publishNewsRequestSchema,
  updateNewsRequestSchema,
  type NewsDto,
} from "@repo/shared-schema";

function nullishText(value: unknown) {
  if (typeof value === "string" && value.trim() === "") return null;
  return value;
}

export const newsFormSchema = z.object({
  categoryId: newsCategoryIdParamSchema
    .nullable()
    .optional()
    .transform((value) => value ?? null),
  title: z.string().trim().min(1, "Title is required.").max(255),
  author: z
    .preprocess(nullishText, z.string().trim().max(120).nullable().optional())
    .transform((value) => value ?? null),
  thumbnailUrl: z
    .preprocess(nullishText, z.string().trim().nullable().optional())
    .transform((value) => value ?? null),
  thumbnailAltText: z
    .preprocess(nullishText, z.string().trim().max(300).nullable().optional())
    .transform((value) => value ?? null),
  thumbnailCredit: z
    .preprocess(nullishText, z.string().trim().max(300).nullable().optional())
    .transform((value) => value ?? null),
  thumbnailPublicId: z
    .preprocess(nullishText, z.string().trim().nullable().optional())
    .transform((value) => value ?? null),
  content: z
    .preprocess(nullishText, z.string().trim().nullable().optional())
    .transform((value) => value ?? null),
  metaDescription: z
    .preprocess(nullishText, z.string().trim().max(300).nullable().optional())
    .transform((value) => value ?? null),
  materialCorrection: z.boolean().default(false),
  correctionNote: z
    .preprocess(nullishText, z.string().trim().max(2000).nullable().optional())
    .transform(value => value ?? null),
  slug: z
    .preprocess(nullishText, z.string().trim().max(512).nullable().optional())
    .transform((value) => value ?? null),
});

export type NewsFormValues = z.infer<typeof newsFormSchema>;

export const defaultNewsFormValues: NewsFormValues = {
  categoryId: null,
  title: "",
  author: null,
  thumbnailUrl: null,
  thumbnailAltText: null,
  thumbnailCredit: null,
  thumbnailPublicId: null,
  content: null,
  metaDescription: null,
  materialCorrection: false,
  correctionNote: null,
  slug: null,
};

export function valuesFromNews(news?: NewsDto): NewsFormValues {
  if (!news) return { ...defaultNewsFormValues };
  return {
    categoryId: news.categoryId,
    title: news.title,
    author: news.author,
    thumbnailUrl: news.thumbnailUrl,
    thumbnailAltText: news.thumbnailAltText ?? null,
    thumbnailCredit: news.thumbnailCredit ?? null,
    thumbnailPublicId: news.thumbnailPublicId,
    content: news.content === null ? null : decodeStoredRichText(news.content),
    metaDescription: news.metaDescription,
    // The already released note is not a new proposed correction.
    materialCorrection: news.reviewState !== "APPROVED" && news.materialCorrection === true,
    correctionNote: news.reviewState !== "APPROVED" && news.materialCorrection ? news.correctionNote ?? null : null,
    slug: news.slug,
  };
}

/**
 * Builds a slug from the title, keeping dashes between words.
 * Spaces and symbols are collapsed into a single dash; the timestamp prefix
 * is added server-side when the news is created.
 */
export function createSlug(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-+/g, "-");
}

/**
 * Review/publish requirements are stricter than draft saves. The backend
 * remains authoritative for category assignment and rich-text sanitization.
 */
export function assessPublishReadiness(
  values: NewsFormValues,
  options: { gallery?: NewsDto["gallery"]; categoryActive?: boolean } = {},
) {
  const result = newsFormSchema.safeParse(values);
  const issues: z.ZodIssue[] = result.success ? [] : [...result.error.issues];
  const add = (field: keyof NewsFormValues, message: string) => {
    if (!issues.some(issue => issue.path[0] === field)) {
      issues.push({ code: z.ZodIssueCode.custom, path: [field], message });
    }
  };
  if (!values.categoryId || options.categoryActive === false) {
    add("categoryId", "Select an active category before publishing.");
  }
  if (values.materialCorrection && !values.correctionNote?.trim()) add("correctionNote", "A public correction note is required for material changes.");
  if (!values.author?.trim()) add("author", "Author is required to publish.");
  if (!values.thumbnailUrl?.startsWith("https://") || !URL.canParse(values.thumbnailUrl)) {
    add("thumbnailUrl", "An HTTPS cover image is required to publish.");
  }
  if (!isMeaningfulCoverAltText(values.thumbnailAltText)) add("thumbnailAltText", "Cover image alt text is required to publish.");
  const text = (values.content ?? "").replace(/<[^>]*>/g, " ")
    .replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (_, entity: string) => {
      const code = entity[0].toLowerCase() === "x" ? parseInt(entity.slice(1), 16) : Number(entity);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : " ";
    }).replace(/&[a-z][a-z0-9]*;/gi, " ");
  const gallery = newsGallerySchema.safeParse(options.gallery ?? []);
  if (!gallery.success || (!/[\p{L}\p{N}]/u.test(text) && !gallery.data.length)) {
    add("content", "Meaningful text or a complete photo gallery is required to publish.");
  }
  return { ready: issues.length === 0, issues };
}

/** Plain text for recovery, never rendered as HTML or sent to a server. */
export function serializeUnsavedNews(values: NewsFormValues): string {
  return JSON.stringify(values, null, 2);
}

export function toCreateNewsRequest(
  values: NewsFormValues,
  publicationStatus: "DRAFT" | "PUBLISHED",
): z.infer<typeof createNewsRequestSchema> {
  return createNewsRequestSchema.parse({
    ...encodeNewsPayload(values),
    publicationStatus,
  });
}

export function toUpdateNewsRequest(
  values: NewsFormValues,
  options: { expectedRevisionVersion?: number } = {},
): z.infer<typeof updateNewsRequestSchema> {
  return updateNewsRequestSchema.parse({
    ...encodeNewsPayload(values),
    expectedRevisionVersion: options.expectedRevisionVersion,
  });
}

export function toPublishNewsRequest(
  values: NewsFormValues,
  options: { expectedUpdatedAt?: string } = {},
): z.infer<typeof publishNewsRequestSchema> {
  return publishNewsRequestSchema.parse({
    ...encodeNewsPayload(values),
    expectedUpdatedAt: options.expectedUpdatedAt,
  });
}

function encodeNewsPayload(values: NewsFormValues): NewsFormValues {
  return {
    ...values,
    content: values.content ? encodeURIComponent(values.content) : values.content,
    correctionNote: values.materialCorrection ? values.correctionNote : null,
  };
}
