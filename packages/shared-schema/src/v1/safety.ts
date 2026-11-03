import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

export const safetyReportTypeSchema = z.enum(["side-effect", "quality-issue"]);
export const safetyReportStatusSchema = z.enum([
  "new",
  "in-progress",
  "closed",
]);
export const safetyMedicalStatusSchema = z.enum([
  "new",
  "responded",
  "awaiting-response",
  "closed",
]);
export const safetyAccountStatusSchema = z.enum([
  "registered",
  "not-registered",
]);

const reporterSchema = z
  .enum(["Patient", "Caregiver", "Healthcare professional"], {
    errorMap: () => ({ message: "Please select who is reporting." }),
  })
  .optional();

// User-facing messages: these schemas validate the public safety forms.
const fullNameSchema = z
  .string()
  .trim()
  .min(1, "Please enter your full name.")
  .max(160, "Full name must be 160 characters or fewer.");
const emailSchema = z
  .string()
  .trim()
  .min(1, "Please enter your email address.")
  .email("Please enter a valid email address.")
  .max(255, "Email must be 255 characters or fewer.");
const phoneSchema = z
  .string()
  .trim()
  .max(64, "Phone number must be 64 characters or fewer.")
  .regex(/^[0-9+\-()\s]*$/, "Phone number can only contain digits, spaces and + - ( ).")
  .nullable()
  .optional();

export const SAFETY_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
export const SAFETY_ATTACHMENT_MAX_FILES = 3;
/** Lower-case extensions accepted for supporting files (checked again by file content). */
export const SAFETY_ATTACHMENT_EXTENSIONS = ["pdf", "jpg", "jpeg", "png"] as const;

function hasAllowedAttachmentExtension(fileName: string) {
  const extension = fileName.toLowerCase().split(".").pop() ?? "";
  return (SAFETY_ATTACHMENT_EXTENSIONS as readonly string[]).includes(extension);
}

/** Opaque, server-signed reference to one uploaded supporting file. */
const attachmentTokensSchema = z
  .array(z.string().min(1).max(2048))
  .max(
    SAFETY_ATTACHMENT_MAX_FILES,
    `You can attach up to ${SAFETY_ATTACHMENT_MAX_FILES} files.`,
  )
  .default([]);
const consentSchema = z.literal(true, {
  errorMap: () => ({ message: "Please confirm your consent to continue." }),
});

const captchaTokenSchema = z.string().trim().min(1, "Captcha verification is required.");

export const safetyPatientGenderSchema = z.enum(["female", "male", "other"], {
  errorMap: () => ({ message: "Please select the patient's gender." }),
});
export type SafetyPatientGender = z.infer<typeof safetyPatientGenderSchema>;

// Patient detail is optional: the reporter may not know it.
const patientInitialsSchema = z
  .string()
  .trim()
  .max(10, "Initials must be 10 characters or fewer.")
  .nullable()
  .optional();
const patientAgeSchema = z
  .number({ invalid_type_error: "Please enter the age as a number." })
  .int("Please enter the age in whole years.")
  .min(0, "Age cannot be negative.")
  .max(130, "Please enter a valid age.")
  .nullable()
  .optional();
const patientGenderSchema = safetyPatientGenderSchema.nullable().optional();

export const createSafetyReportRequestSchema = z.object({
  type: safetyReportTypeSchema,
  reporterType: reporterSchema,
  fullName: fullNameSchema,
  email: emailSchema,
  phone: phoneSchema,
  productName: z
    .string()
    .trim()
    .min(1, "Please enter the product name.")
    .max(255, "Product name must be 255 characters or fewer."),
  batchNumber: z
    .string()
    .trim()
    .max(120, "Batch number must be 120 characters or fewer.")
    .nullable()
    .optional(),
  patientInitials: patientInitialsSchema,
  patientAge: patientAgeSchema,
  patientGender: patientGenderSchema,
  description: z
    .string()
    .trim()
    .min(1, "Please describe what happened.")
    .max(5000, "Description must be 5000 characters or fewer."),
  attachmentTokens: attachmentTokensSchema,
  consent: consentSchema,
  captchaToken: captchaTokenSchema,
});

/** Step one of a public file upload: ask for a signed, single-file upload slot. */
export const createSafetyUploadRequestSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1, "File name is required.")
    .max(255, "File name must be 255 characters or fewer.")
    .refine(hasAllowedAttachmentExtension, "Only PDF, JPG, JPEG and PNG files are allowed."),
  byteSize: z
    .number()
    .int()
    .min(1, "The file is empty.")
    .max(SAFETY_ATTACHMENT_MAX_BYTES, "Each file must be 5MB or smaller."),
  captchaToken: captchaTokenSchema,
});

export const safetyUploadDtoSchema = z.object({
  /** Cloudinary endpoint the browser posts the file to, with `fields`. */
  uploadUrl: z.string().url(),
  fields: z.record(z.string()),
  /** Send this back in `attachmentTokens` when submitting the report. */
  uploadToken: z.string(),
  expiresAt: isoDateStringSchema,
});

export const safetyReportAttachmentDtoSchema = z.object({
  id: z.string(),
  fileName: z.string(),
  format: z.string(),
  bytes: z.number().int(),
  createdAt: isoDateStringSchema,
});

export const safetyAttachmentDownloadDtoSchema = z.object({
  url: z.string().url(),
  expiresAt: isoDateStringSchema,
});

export const createSafetyMedicalRequestSchema = z.object({
  reporterType: reporterSchema,
  fullName: fullNameSchema,
  email: emailSchema,
  phone: phoneSchema,
  productName: z
    .string()
    .trim()
    .max(255, "Product name must be 255 characters or fewer.")
    .nullable()
    .optional(),
  question: z
    .string()
    .trim()
    .min(1, "Please enter your question.")
    .max(5000, "Question must be 5000 characters or fewer."),
  consent: consentSchema,
  captchaToken: captchaTokenSchema,
});

export const safetyReportIdParamSchema = z
  .string()
  .regex(/^\d+$/, "Expected numeric id");

export const safetyReportListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().min(1).max(128).optional(),
  type: safetyReportTypeSchema,
  status: safetyReportStatusSchema.optional(),
  /** Only items created at or after this time (dashboard date range). */
  createdFrom: isoDateStringSchema.optional(),
  sortBy: z
    .enum(["createdAt", "updatedAt", "fullName", "productName"])
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export const safetyMedicalListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().min(1).max(128).optional(),
  status: safetyMedicalStatusSchema.optional(),
  /** Only items created at or after this time (dashboard date range). */
  createdFrom: isoDateStringSchema.optional(),
  sortBy: z
    .enum(["createdAt", "updatedAt", "fullName", "productName"])
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export const updateSafetyReportRequestSchema = z
  .object({
    reporterType: z.string().trim().max(80).nullable().optional(),
    fullName: z.string().trim().min(1).max(160).optional(),
    email: z.string().trim().email().max(255).optional(),
    phone: z.string().trim().max(64).nullable().optional(),
    productName: z.string().trim().min(1).max(255).optional(),
    batchNumber: z.string().trim().max(120).nullable().optional(),
    patientInitials: patientInitialsSchema,
    patientAge: patientAgeSchema,
    patientGender: patientGenderSchema,
    description: z.string().trim().min(1).max(5000).optional(),
    adminNote: z.string().trim().max(5000).nullable().optional(),
  })
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one field is required",
  );

export const changeSafetyReportStatusRequestSchema = z.object({
  status: safetyReportStatusSchema,
  note: z.string().trim().max(5000).nullable().optional(),
});

export const safetyReportDtoSchema = z.object({
  id: z.string(),
  type: safetyReportTypeSchema,
  status: safetyReportStatusSchema,
  reporterType: z.string().nullable(),
  fullName: z.string(),
  email: z.string(),
  phone: z.string().nullable(),
  productName: z.string(),
  batchNumber: z.string().nullable(),
  patientInitials: z.string().nullable(),
  patientAge: z.number().int().nullable(),
  patientGender: safetyPatientGenderSchema.nullable(),
  description: z.string(),
  consent: z.boolean(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
});

export const SAFETY_REPORT_LOG_COMMENT_MAX_LENGTH = 2000;

export const createSafetyReportLogCommentRequestSchema = z.object({
  body: z.string().trim().min(1).max(SAFETY_REPORT_LOG_COMMENT_MAX_LENGTH),
});

export const safetyReportLogCommentDtoSchema = z.object({
  id: z.string(),
  body: z.string(),
  authorId: z.string().nullable(),
  authorName: z.string().nullable(),
  createdAt: isoDateStringSchema,
});

export const safetyReportLogDtoSchema = z.object({
  id: z.string(),
  fromStatus: safetyReportStatusSchema.nullable(),
  toStatus: safetyReportStatusSchema,
  note: z.string().nullable(),
  actorName: z.string().nullable(),
  createdAt: isoDateStringSchema,
  /**
   * Comments under a status change, oldest first. Empty for the "submitted"
   * entry and for viewers without update permission on the report type.
   */
  comments: z.array(safetyReportLogCommentDtoSchema).default([]),
});

export const safetyReportDetailDtoSchema = safetyReportDtoSchema.extend({
  logs: z.array(safetyReportLogDtoSchema),
  attachments: z.array(safetyReportAttachmentDtoSchema),
});

export const safetyReportListItemDtoSchema = safetyReportDtoSchema.pick({
  id: true,
  type: true,
  status: true,
  reporterType: true,
  fullName: true,
  email: true,
  productName: true,
  batchNumber: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  accountStatus: safetyAccountStatusSchema,
});

export const safetyReportListResponseSchema = z.object({
  data: z.array(safetyReportListItemDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

export const safetyMedicalDtoSchema = z.object({
  id: z.string(),
  status: safetyMedicalStatusSchema,
  reporterType: z.string().nullable(),
  fullName: z.string(),
  email: z.string(),
  phone: z.string().nullable(),
  productName: z.string().nullable(),
  question: z.string(),
  consent: z.boolean(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
});

export const safetyMedicalListItemDtoSchema = safetyMedicalDtoSchema.pick({
  id: true,
  status: true,
  reporterType: true,
  fullName: true,
  email: true,
  productName: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  accountStatus: safetyAccountStatusSchema,
});

export const safetyMedicalConversationDtoSchema = z.object({
  id: z.string(),
  senderType: z.enum(["admin", "requester"]),
  senderName: z.string(),
  senderEmail: z.string().nullable(),
  message: z.string(),
  attachmentUrls: z.array(z.string().url()),
  /** Private files from the requester (HCP replies); fetch via a download link. */
  attachments: z.array(safetyReportAttachmentDtoSchema),
  createdAt: isoDateStringSchema,
});

export const safetyMedicalClosureDtoSchema = z.object({
  note: z.string(),
  closedAt: isoDateStringSchema,
  closedByName: z.string().nullable(),
});

export const safetyMedicalDetailDtoSchema = safetyMedicalDtoSchema.extend({
  conversations: z.array(safetyMedicalConversationDtoSchema),
  accountStatus: safetyAccountStatusSchema,
  /** Set once the ticket is closed with an admin note (TC-CRMI-04). */
  closure: safetyMedicalClosureDtoSchema.nullable(),
});

export const sendSafetyMedicalResponseRequestSchema = z.object({
  message: z.string().trim().min(1).max(10000),
  attachmentUrls: z.array(z.string().trim().url()).max(20).default([]),
});

export const safetyMedicalListResponseSchema = z.object({
  data: z.array(safetyMedicalListItemDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

export const publicSafetyApi = makeApi([
  {
    method: "post",
    path: "/api/v1/public/safety/reports",
    alias: "createSafetyReport",
    parameters: [
      { name: "body", type: "Body", schema: createSafetyReportRequestSchema },
    ],
    response: dataResponseSchema(safetyReportDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/public/safety/uploads",
    alias: "createSafetyUpload",
    parameters: [
      { name: "body", type: "Body", schema: createSafetyUploadRequestSchema },
    ],
    response: dataResponseSchema(safetyUploadDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/public/safety/medical-information",
    alias: "createSafetyMedical",
    parameters: [
      { name: "body", type: "Body", schema: createSafetyMedicalRequestSchema },
    ],
    response: dataResponseSchema(safetyMedicalDtoSchema),
  },
]);

export const safetyReportsApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/safety/reports",
    alias: "listSafetyReports",
    parameters: [
      { name: "query", type: "Query", schema: safetyReportListQuerySchema },
    ],
    response: safetyReportListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/admin/safety/reports/:id",
    alias: "getSafetyReport",
    response: dataResponseSchema(safetyReportDetailDtoSchema),
  },
  {
    method: "patch",
    path: "/api/v1/admin/safety/reports/:id",
    alias: "updateSafetyReport",
    parameters: [
      { name: "body", type: "Body", schema: updateSafetyReportRequestSchema },
    ],
    response: dataResponseSchema(safetyReportDetailDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/safety/reports/:id/status",
    alias: "changeSafetyReportStatus",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: changeSafetyReportStatusRequestSchema,
      },
    ],
    response: dataResponseSchema(safetyReportDetailDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/safety/reports/:id/logs/:logId/comments",
    alias: "createSafetyReportLogComment",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: createSafetyReportLogCommentRequestSchema,
      },
    ],
    response: dataResponseSchema(safetyReportDetailDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/safety/reports/:id/attachments/:attachmentId/download",
    alias: "createSafetyAttachmentDownload",
    response: dataResponseSchema(safetyAttachmentDownloadDtoSchema),
  },
]);

export const safetyMedicalApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/safety/medical-information",
    alias: "listSafetyMedical",
    parameters: [
      { name: "query", type: "Query", schema: safetyMedicalListQuerySchema },
    ],
    response: safetyMedicalListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/admin/safety/medical-information/:id",
    alias: "getSafetyMedical",
    response: dataResponseSchema(safetyMedicalDetailDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/safety/medical-information/:id/respond",
    alias: "sendSafetyMedicalResponse",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: sendSafetyMedicalResponseRequestSchema,
      },
    ],
    response: dataResponseSchema(safetyMedicalDetailDtoSchema),
  },
]);

export type SafetyReportType = z.infer<typeof safetyReportTypeSchema>;
export type SafetyReportStatus = z.infer<typeof safetyReportStatusSchema>;
export type SafetyMedicalStatus = z.infer<typeof safetyMedicalStatusSchema>;
export type SafetyAccountStatus = z.infer<typeof safetyAccountStatusSchema>;
export type CreateSafetyReportRequest = z.infer<
  typeof createSafetyReportRequestSchema
>;
export type CreateSafetyMedicalRequest = z.infer<
  typeof createSafetyMedicalRequestSchema
>;
export type SafetyReportListQuery = z.infer<typeof safetyReportListQuerySchema>;
export type SafetyMedicalListQuery = z.infer<
  typeof safetyMedicalListQuerySchema
>;
export type UpdateSafetyReportRequest = z.infer<
  typeof updateSafetyReportRequestSchema
>;
export type ChangeSafetyReportStatusRequest = z.infer<
  typeof changeSafetyReportStatusRequestSchema
>;
export type SafetyReportDto = z.infer<typeof safetyReportDtoSchema>;
export type SafetyReportLogDto = z.infer<typeof safetyReportLogDtoSchema>;
export type SafetyReportLogCommentDto = z.infer<
  typeof safetyReportLogCommentDtoSchema
>;
export type CreateSafetyReportLogCommentRequest = z.infer<
  typeof createSafetyReportLogCommentRequestSchema
>;
export type SafetyReportDetailDto = z.infer<typeof safetyReportDetailDtoSchema>;
export type SafetyReportListItemDto = z.infer<
  typeof safetyReportListItemDtoSchema
>;
export type SafetyReportListResponse = z.infer<
  typeof safetyReportListResponseSchema
>;
export type SafetyMedicalDto = z.infer<typeof safetyMedicalDtoSchema>;
export type SafetyMedicalListItemDto = z.infer<
  typeof safetyMedicalListItemDtoSchema
>;
export type SafetyMedicalConversationDto = z.infer<
  typeof safetyMedicalConversationDtoSchema
>;
export type SafetyMedicalDetailDto = z.infer<
  typeof safetyMedicalDetailDtoSchema
>;
export type SendSafetyMedicalResponseRequest = z.infer<
  typeof sendSafetyMedicalResponseRequestSchema
>;
export type SafetyMedicalListResponse = z.infer<
  typeof safetyMedicalListResponseSchema
>;

/** HCP portal "Ask Medical Affairs": identity comes from the session. */
export const createHcpMedicalInquiryRequestSchema = z.object({
  productName: z
    .string()
    .trim()
    .max(255, "Product name must be 255 characters or fewer.")
    .nullable()
    .optional(),
  question: z
    .string()
    .trim()
    .min(1, "Please enter your question.")
    .max(5000, "Question must be 5000 characters or fewer."),
});
export type CreateHcpMedicalInquiryRequest = z.infer<
  typeof createHcpMedicalInquiryRequestSchema
>;

/** HCP portal: the signed-in user's own requests (matched by verified email). */
export const hcpMedicalInquiryListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  /** Searches the product name. */
  q: z.string().trim().min(1).max(128).optional(),
  status: safetyMedicalStatusSchema.optional(),
});
export type HcpMedicalInquiryListQuery = z.infer<typeof hcpMedicalInquiryListQuerySchema>;

/** HCP follow-up message; allowed only right after a representative replied. */
export const replyHcpMedicalInquiryRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Please write your message.")
    .max(5000, "Message must be 5000 characters or fewer."),
  attachmentTokens: attachmentTokensSchema,
});
export type ReplyHcpMedicalInquiryRequest = z.infer<
  typeof replyHcpMedicalInquiryRequestSchema
>;

/** HCP reply attachment slot: signed-in, so no captcha. */
export const createHcpMedicalUploadRequestSchema = createSafetyUploadRequestSchema.omit({
  captchaToken: true,
});
export type CreateHcpMedicalUploadRequest = z.infer<typeof createHcpMedicalUploadRequestSchema>;

export const closeSafetyMedicalRequestSchema = z.object({
  note: z
    .string()
    .trim()
    .min(1, "Please write an admin note.")
    .max(2000, "Admin note must be 2000 characters or fewer."),
});
export type CloseSafetyMedicalRequest = z.infer<typeof closeSafetyMedicalRequestSchema>;
export type CreateSafetyUploadRequest = z.infer<typeof createSafetyUploadRequestSchema>;
export type SafetyUploadDto = z.infer<typeof safetyUploadDtoSchema>;
export type SafetyReportAttachmentDto = z.infer<typeof safetyReportAttachmentDtoSchema>;
export type SafetyAttachmentDownloadDto = z.infer<typeof safetyAttachmentDownloadDtoSchema>;
