import { z } from "zod";
import {
  parseVideoUrl,
  VIDEO_URL_REQUIREMENT,
  createPremiumContentRequestSchema,
  premiumContentAccessTypeSchema,
  premiumContentCopyrightStatusSchema,
  premiumContentTypeSchema,
  publishPremiumContentRequestSchema,
  updatePremiumContentRequestSchema,
  type PremiumContentDto,
} from "@repo/shared-schema";

function nullishText(value: unknown) {
  if (typeof value === "string" && value.trim() === "") return null;
  return value;
}

const nullableText = (max?: number) =>
  z
    .preprocess(
      nullishText,
      (max ? z.string().trim().max(max) : z.string().trim())
        .nullable()
        .optional(),
    )
    .transform((value) => value ?? null);

const nullablePositiveInteger = z
  .preprocess(
    (value) => {
      if (value === "" || value === null || value === undefined) return null;
      return Number(value);
    },
    z.number().int().min(1).nullable().optional(),
  )
  .transform((value) => value ?? null);

export const premiumContentFormSchema = z
  .object({
    type: premiumContentTypeSchema,
    title: z.string().trim().min(1, "Content title is required.").max(255),
    author: nullableText(160),
    thumbnailUrl: nullableText(),
    thumbnailPublicId: nullableText(255),
    content: nullableText(),
    information: nullableText(10000),
    videoUrl: nullableText(),
    videoPublicId: nullableText(255),
    shortDescription: nullableText(),
    durationMinutes: nullablePositiveInteger,
    readingTimeMinutes: nullablePositiveInteger,
    accessType: premiumContentAccessTypeSchema.nullable().optional(),
    contentOwner: nullableText(160),
    copyrightStatus: premiumContentCopyrightStatusSchema.nullable().optional(),
    lastReviewed: nullableText(),
    source: nullableText(255),
  })
  .superRefine((value, context) => {
    if (value.type === "ARTICLE" && value.videoUrl) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["videoUrl"],
        message: "Video URL is only available for video content.",
      });
    }
    if (value.videoUrl && !parseVideoUrl(value.videoUrl)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["videoUrl"],
        message: VIDEO_URL_REQUIREMENT,
      });
    }
    if (value.type === "VIDEO" && value.content) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["content"],
        message: "Article content is only available for article content.",
      });
    }
  });

export const premiumContentPublishFormSchema =
  premiumContentFormSchema.superRefine((value, context) => {
    const requiredFields = [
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
            ["videoUrl", value.videoUrl, "Video URL is required to publish."],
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
      ...requiredFields,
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
  });

export type PremiumContentFormValues = z.infer<
  typeof premiumContentFormSchema
>;

export const defaultPremiumContentFormValues: PremiumContentFormValues = {
  type: "ARTICLE",
  title: "",
  author: null,
  thumbnailUrl: null,
  thumbnailPublicId: null,
  content: null,
  information: null,
  videoUrl: null,
  videoPublicId: null,
  shortDescription: null,
  durationMinutes: null,
  readingTimeMinutes: null,
  accessType: null,
  contentOwner: null,
  copyrightStatus: null,
  lastReviewed: null,
  source: null,
};

function isoDateToInput(value: string | null) {
  return value ? value.slice(0, 10) : null;
}

function inputDateToIso(value: string | null) {
  return value ? new Date(`${value}T00:00:00.000Z`).toISOString() : null;
}

export function valuesFromPremiumContent(
  premiumContent?: PremiumContentDto,
): PremiumContentFormValues {
  if (!premiumContent) return defaultPremiumContentFormValues;
  return {
    type: premiumContent.type,
    title: premiumContent.title,
    author: premiumContent.author,
    thumbnailUrl: premiumContent.thumbnailUrl,
    thumbnailPublicId: premiumContent.thumbnailPublicId,
    content: premiumContent.content,
    information: premiumContent.information,
    videoUrl: premiumContent.videoUrl,
    videoPublicId: premiumContent.videoPublicId,
    shortDescription: premiumContent.shortDescription,
    durationMinutes: premiumContent.durationMinutes,
    readingTimeMinutes: premiumContent.readingTimeMinutes,
    accessType: premiumContent.accessType,
    contentOwner: premiumContent.contentOwner,
    copyrightStatus: premiumContent.copyrightStatus,
    lastReviewed: isoDateToInput(premiumContent.lastReviewed),
    source: premiumContent.source,
  };
}

export function assessPremiumContentPublishReadiness(
  values: PremiumContentFormValues,
) {
  const result = premiumContentPublishFormSchema.safeParse(values);
  return {
    ready: result.success,
    issues: result.success ? [] : result.error.issues,
  };
}

export function toCreatePremiumContentRequest(
  values: PremiumContentFormValues,
  publicationStatus: "DRAFT" | "PUBLISHED",
): z.infer<typeof createPremiumContentRequestSchema> {
  return createPremiumContentRequestSchema.parse({
    ...encodePremiumContentPayload(values),
    publicationStatus,
  });
}

export function toUpdatePremiumContentRequest(
  values: PremiumContentFormValues,
  options: { expectedUpdatedAt?: string } = {},
): z.infer<typeof updatePremiumContentRequestSchema> {
  return updatePremiumContentRequestSchema.parse({
    ...encodePremiumContentPayload(values),
    publicationStatus: "DRAFT",
    expectedUpdatedAt: options.expectedUpdatedAt,
  });
}

export function toPublishPremiumContentRequest(
  values: PremiumContentFormValues,
  options: { expectedUpdatedAt?: string } = {},
): z.infer<typeof publishPremiumContentRequestSchema> {
  return publishPremiumContentRequestSchema.parse({
    ...encodePremiumContentPayload(values),
    expectedUpdatedAt: options.expectedUpdatedAt,
  });
}

function encodePremiumContentPayload(values: PremiumContentFormValues) {
  return {
    ...values,
    content: values.content ? encodeURIComponent(values.content) : values.content,
    lastReviewed: inputDateToIso(values.lastReviewed),
  };
}
