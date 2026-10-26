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
  topic: z.enum(contactSubmissionTopicSchema.options, {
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
