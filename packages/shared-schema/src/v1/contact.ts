import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

export const contactSubmissionTopicSchema = z.enum([
  "business",
  "distribution",
  "partnership",
  "other",
]);

export const createContactSubmissionRequestSchema = z.object({
  fullName: z.string().trim().min(1).max(160),
  organization: z.string().trim().max(255).nullable().optional(),
  topic: contactSubmissionTopicSchema,
  email: z.string().trim().email().max(255),
  message: z.string().trim().min(1).max(5000),
  captchaToken: z.string().trim().min(1, "Captcha verification is required."),
});

export const contactSubmissionDtoSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  organization: z.string().nullable(),
  topic: contactSubmissionTopicSchema,
  email: z.string(),
  message: z.string(),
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
