import { z } from "zod";
import {
  createNewsRequestSchema,
  decodeStoredRichText,
  isMeaningfulCoverAltText,
  newsGalleryInputSchema,
  newsGalleryEntrySchema,
  newsVideoDraftSchema,
  newsVideoPublishedSchema,
  type NewsGalleryEntry,
  newsCategoryIdParamSchema,
  newsAuthorIdSchema,
  newsTopicIdsSchema,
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
  authorProfileId: newsAuthorIdSchema.nullable().optional(),
  topicIds: newsTopicIdsSchema.optional(),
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
  // Form rows can be incomplete while the editor is typing. The explicit
  // gallery save/review validation uses the stricter API contract below.
  gallery: z.array(newsGalleryEntrySchema.extend({
    altText: z.string(), caption: z.string(), credit: z.string(),
  })).default([]),
  photoStory: z.boolean().default(false),
  video: newsVideoDraftSchema.nullable().optional(),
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
  gallery: [],
  photoStory: false,
  content: null,
  metaDescription: null,
  materialCorrection: false,
  correctionNote: null,
  slug: null,
};

export function valuesFromNews(news?: NewsDto): NewsFormValues {
  if (!news) return { ...defaultNewsFormValues, gallery: [] };
  return {
    categoryId: news.categoryId,
    title: news.title,
    author: news.author,
    ...(news.authorProfile ? { authorProfileId: news.authorProfile.id } : {}),
    ...(news.topicIds ? {topicIds:news.topicIds} : {}),
    thumbnailUrl: news.thumbnailUrl,
    thumbnailAltText: news.thumbnailAltText ?? null,
    thumbnailCredit: news.thumbnailCredit ?? null,
    thumbnailPublicId: news.thumbnailPublicId,
    gallery: (news.gallery ?? []).map(photo => ({ ...photo })),
    photoStory: Boolean(news.gallery?.length),
    ...(news.video !== undefined ? {video:news.video} : {}),
    content: news.content === null ? null : decodeStoredRichText(news.content),
    metaDescription: news.metaDescription,
    // The already released note is not a new proposed correction.
    materialCorrection: news.reviewState !== "APPROVED" && news.materialCorrection === true,
    correctionNote: news.reviewState !== "APPROVED" && news.materialCorrection ? news.correctionNote ?? null : null,
    slug: news.slug,
  };
}

export function orderedGallery(entries: NewsGalleryEntry[]): NewsGalleryEntry[] {
  return entries.map((photo, position) => ({
    ...(photo.assetId ? { assetId: photo.assetId } : {}),
    position, url: photo.url, altText: photo.altText, caption: photo.caption, credit: photo.credit,
  }));
}

/** Ignore derived positions in comparisons, but retain the sequence and every
 * placement field. Omit unchanged galleries so unresolved legacy snapshots
 * survive edits to other article fields without being sent as new media. */
export function galleryChanged(entries: NewsGalleryEntry[], original?: NewsDto["gallery"]): boolean {
  return JSON.stringify(orderedGallery(entries)) !== JSON.stringify(orderedGallery(original ?? []));
}

export function galleryValidationIssues(entries: NewsGalleryEntry[], photoStory = false): z.ZodIssue[] {
  const result = newsGalleryInputSchema.safeParse(orderedGallery(entries));
  const issues: z.ZodIssue[] = result.success ? [] : result.error.issues.map(issue => ({
    ...issue, path: ["gallery", ...issue.path],
  }));
  if (photoStory && entries.length === 0) issues.push({
    code: z.ZodIssueCode.custom, path: ["gallery"], message: "Add at least one photo for a photo story.",
  });
  return issues;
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
  if (values.video) {
    const video = newsVideoPublishedSchema.safeParse(withSelectedVideoPoster(values));
    if (!video.success) issues.push(...video.error.issues.map(issue => ({...issue,path:["video",...issue.path]})));
  }
  const gallery = options.gallery ?? values.gallery;
  const galleryIssues = galleryValidationIssues(gallery, values.photoStory);
  issues.push(...galleryIssues);
  if (galleryIssues.length || (!/[\p{L}\p{N}]/u.test(text) && !gallery.length)) {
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
  options: { expectedRevisionVersion?: number; originalGallery?: NewsDto["gallery"] } = {},
): z.infer<typeof updateNewsRequestSchema> {
  return updateNewsRequestSchema.parse({
    ...encodeNewsPayload(values, galleryChanged(values.gallery, options.originalGallery)),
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

/** The contract deliberately uses the same registered cover as the poster.
 * Replacing the cover changes the next draft only; canceling the media picker
 * never changes these fields. Incomplete draft metadata remains editable. */
export function withSelectedVideoPoster(values: NewsFormValues) {
  if (!values.video) return values.video;
  const {poster: _previous, ...video} = values.video;
  return {
    ...video,
    ...(values.thumbnailUrl && isMeaningfulCoverAltText(values.thumbnailAltText)
      ? { poster: {url: values.thumbnailUrl, altText: values.thumbnailAltText!.trim()} } : {}),
  };
}

function encodeNewsPayload(values: NewsFormValues, includeGallery = values.gallery.length > 0) {
  const { gallery, photoStory: _photoStory, ...article } = values;
  return {
    ...article,
    ...(values.video !== undefined ? { video: withSelectedVideoPoster(values) } : {}),
    ...(includeGallery ? { gallery: orderedGallery(gallery) } : {}),
    content: values.content ? encodeURIComponent(values.content) : values.content,
    correctionNote: values.materialCorrection ? values.correctionNote : null,
  };
}
