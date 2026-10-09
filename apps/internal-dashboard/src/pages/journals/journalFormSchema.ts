import { z } from "zod";
import {
  createJournalRequestSchema,
  journalAccessTypeSchema,
  journalCopyrightStatusSchema,
  journalIdParamSchema,
  publishJournalRequestSchema,
  updateJournalRequestSchema,
  type JournalDto,
} from "@repo/shared-schema";

const attachmentFormSchema = z.object({
  name: z.string().trim().min(1),
  url: z.string().trim().optional(),
  mimeType: z.string().trim().optional(),
  sizeBytes: z.number().int().min(0).optional(),
});

export const journalFormSchema = z.object({
  categoryId: journalIdParamSchema
    .nullable()
    .optional()
    .transform((value) => value ?? null),
  title: z.string().trim().min(1, "Title is required.").max(255),
  sourceUrl: z.string().trim().url("Enter a valid Source/URL."),
  attachments: z
    .array(attachmentFormSchema)
    .min(1, "At least one attachment is required.")
    .max(5, "Maximum 5 attachments."),
  evidenceSummary: z.string().trim().min(1, "Evidence summary is required."),
  abstract: z.string().trim().min(1, "Abstract is required."),
  keyPoints: z
    .array(z.object({ value: z.string().trim().min(1, "Key point is required.") }))
    .min(1),
  accessType: journalAccessTypeSchema.nullable().refine(Boolean, {
    message: "Access type is required.",
  }),
  authorName: z.string().trim().min(1, "Author name is required.").max(160),
  publisher: z.string().trim().min(1, "Publisher is required.").max(160),
  copyrightStatus: journalCopyrightStatusSchema.nullable().refine(Boolean, {
    message: "Copyright status is required.",
  }),
  lastReviewed: z.string().trim().min(1, "Last reviewed date is required."),
});

export type JournalFormValues = z.infer<typeof journalFormSchema>;

export const defaultJournalFormValues: JournalFormValues = {
  categoryId: null,
  title: "",
  sourceUrl: "",
  attachments: [],
  evidenceSummary: "",
  abstract: "",
  keyPoints: [{ value: "" }, { value: "" }],
  accessType: null,
  authorName: "",
  publisher: "",
  copyrightStatus: null,
  lastReviewed: "",
};

export function valuesFromJournal(journal?: JournalDto): JournalFormValues {
  if (!journal) return defaultJournalFormValues;
  return {
    categoryId: journal.categoryId ?? null,
    title: journal.title,
    sourceUrl: journal.sourceUrl,
    attachments: journal.attachments,
    evidenceSummary: decodeRichTextContent(journal.evidenceSummary),
    abstract: decodeRichTextContent(journal.abstract),
    keyPoints: journal.keyPoints,
    accessType: journal.accessType,
    authorName: journal.authorName,
    publisher: journal.publisher,
    copyrightStatus: journal.copyrightStatus,
    lastReviewed: journal.lastReviewed.slice(0, 10),
  };
}

export function toCreateJournalRequest(
  values: JournalFormValues,
  publicationStatus: "DRAFT" | "PUBLISHED",
): z.infer<typeof createJournalRequestSchema> {
  return createJournalRequestSchema.parse({
    ...values,
    evidenceSummary: encodeRichTextContent(values.evidenceSummary),
    abstract: encodeRichTextContent(values.abstract),
    accessType: values.accessType,
    copyrightStatus: values.copyrightStatus,
    lastReviewed: toIsoDateTime(values.lastReviewed),
    publicationStatus,
  });
}

export function toUpdateJournalRequest(
  values: JournalFormValues,
  options: { expectedUpdatedAt?: string } = {},
): z.infer<typeof updateJournalRequestSchema> {
  return updateJournalRequestSchema.parse({
    ...values,
    evidenceSummary: encodeRichTextContent(values.evidenceSummary),
    abstract: encodeRichTextContent(values.abstract),
    accessType: values.accessType,
    copyrightStatus: values.copyrightStatus,
    lastReviewed: toIsoDateTime(values.lastReviewed),
    publicationStatus: "DRAFT",
    expectedUpdatedAt: options.expectedUpdatedAt,
  });
}

export function toPublishJournalRequest(
  values: JournalFormValues,
  options: { expectedUpdatedAt?: string } = {},
): z.infer<typeof publishJournalRequestSchema> {
  return publishJournalRequestSchema.parse({
    ...values,
    evidenceSummary: encodeRichTextContent(values.evidenceSummary),
    abstract: encodeRichTextContent(values.abstract),
    accessType: values.accessType,
    copyrightStatus: values.copyrightStatus,
    lastReviewed: toIsoDateTime(values.lastReviewed),
    publicationStatus: "PUBLISHED",
    expectedUpdatedAt: options.expectedUpdatedAt,
  });
}

function encodeRichTextContent(value: string): string {
  return encodeURIComponent(value);
}

function decodeRichTextContent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function toIsoDateTime(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  // The form stores lastReviewed as a date-only value (YYYY-MM-DD); the API
  // expects a full ISO datetime, so append a UTC midnight when absent.
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T00:00:00.000Z`;
  }
  return trimmed;
}
