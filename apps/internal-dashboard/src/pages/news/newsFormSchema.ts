import { z } from "zod";
import {
  createNewsRequestSchema,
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
  thumbnailPublicId: z
    .preprocess(nullishText, z.string().trim().nullable().optional())
    .transform((value) => value ?? null),
  content: z
    .preprocess(nullishText, z.string().trim().nullable().optional())
    .transform((value) => value ?? null),
  metaDescription: z
    .preprocess(nullishText, z.string().trim().max(300).nullable().optional())
    .transform((value) => value ?? null),
  slug: z
    .preprocess(nullishText, z.string().trim().max(512).nullable().optional())
    .transform((value) => value ?? null),
});

export const newsPublishFormSchema = newsFormSchema.extend({
  categoryId: newsCategoryIdParamSchema
    .refine((value) => Boolean(value), "Category is required to publish.")
    .transform((value) => value ?? null),
  author: z.string().trim().min(1, "Author is required to publish.").max(120),
  thumbnailUrl: z.string().trim().min(1, "Thumbnail is required to publish."),
  content: z.string().trim().min(1, "Content is required to publish."),
});

export type NewsFormValues = z.infer<typeof newsFormSchema>;

export const defaultNewsFormValues: NewsFormValues = {
  categoryId: null,
  title: "",
  author: null,
  thumbnailUrl: null,
  thumbnailAltText: null,
  thumbnailPublicId: null,
  content: null,
  metaDescription: null,
  slug: null,
};

function decodeStoredContent(content: string | null): string | null {
  if (content === null || !/^%[\da-f]{2}/i.test(content)) return content;
  try {
    return decodeURIComponent(content);
  } catch {
    return content;
  }
}

export function valuesFromNews(news?: NewsDto): NewsFormValues {
  if (!news) return defaultNewsFormValues;
  return {
    categoryId: news.categoryId,
    title: news.title,
    author: news.author,
    thumbnailUrl: news.thumbnailUrl,
    thumbnailAltText: news.thumbnailAltText ?? null,
    thumbnailPublicId: news.thumbnailPublicId,
    content: decodeStoredContent(news.content),
    metaDescription: news.metaDescription,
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

export function assessPublishReadiness(values: NewsFormValues) {
  const result = newsPublishFormSchema.safeParse(values);
  return {
    ready: result.success,
    issues: result.success ? [] : result.error.issues,
  };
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
  };
}
