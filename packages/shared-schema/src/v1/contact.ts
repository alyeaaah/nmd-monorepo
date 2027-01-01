import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

export const contactSubmissionTopicSchema = z.enum([
  "business",
  "distribution",
  "partnership",
  "other",
  "news_tip",
  "correction",
  "feedback",
]);

export const contactCreateTopics = ["news_tip", "correction", "partnership", "feedback"] as const;

/** Accept only a public article identifier on the configured publication origin. */
export function normalizeContactArticleUrl(value: string, publicSiteUrl: string): string | null {
  try {
    if (!/^https?:\/\/[^\s\\]+$/i.test(value) || /[\\\u0000-\u0020]/.test(value)) return null;
    if (!/^https?:\/\/[^/?#]+\/news\/[a-z0-9]+(?:-[a-z0-9]+)*\/?(?:[?#].*)?$/i.test(value)) return null;
    const url = new URL(value);
    if (url.origin !== new URL(publicSiteUrl).origin || url.username || url.password) return null;
    if (!/^\/news\/[a-z0-9]+(?:-[a-z0-9]+)*\/?$/.test(url.pathname)) return null;
    if ([...url.searchParams.keys()].some(key => /preview|token/i.test(key))) return null;
    return url.origin + url.pathname.replace(/\/$/, "");
  } catch { return null; }
}

export const createContactSubmissionRequestSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, "Please enter your full name.")
    .max(160, "Full name must be 160 characters or fewer."),
  organization: z
    .string()
    .trim()
    .max(255, "Organization must be 255 characters or fewer.")
    .nullable()
    .optional(),
  topic: z.enum(contactCreateTopics, {
    errorMap: () => ({ message: "Please choose a topic." }),
  }),
  email: z
    .string()
    .trim()
    .min(1, "Please enter your email address.")
    .email("Please enter a valid email address.")
    .max(255, "Email must be 255 characters or fewer."),
  message: z
    .string()
    .trim()
    .min(1, "Please enter your message.")
    .max(5000, "Message must be 5000 characters or fewer."),
  articleUrl: z.string().trim().max(2048, "Article URL is too long.").nullable().optional(),
  captchaToken: z.string().trim().min(1, "Captcha verification is required."),
});

export const contactSubmissionDtoSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  organization: z.string().nullable(),
  topic: contactSubmissionTopicSchema,
  email: z.string(),
  message: z.string(),
  articleUrl: z.string().nullable(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
});

export type CreateContactSubmissionRequest = z.infer<
  typeof createContactSubmissionRequestSchema
>;
export type ContactSubmissionDto = z.infer<typeof contactSubmissionDtoSchema>;

export const publicContactApi = makeApi([
  {
    method: "post",
    path: "/api/v1/public/contact",
    alias: "createContactSubmission",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: createContactSubmissionRequestSchema,
      },
    ],
    response: dataResponseSchema(contactSubmissionDtoSchema),
  },
]);
