import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

export const mediaAssetIdParamSchema = z.string().min(1);

export const mediaAssetDtoSchema = z.object({
  publicId: z.string(),
  url: z.string(),
  format: z.string(),
  byteSize: z.number().int().nonnegative(),
  createdAt: isoDateStringSchema,
});

export const uploadMediaResponseSchema =
  dataResponseSchema(mediaAssetDtoSchema);

/**
 * Direct-to-Cloudinary uploads. The browser sends bytes straight to
 * Cloudinary (no 4.5MB serverless body limit, no bytes through the API):
 *   1. POST /admin/media/direct-uploads           -> signed form fields
 *   2. browser POSTs the file to `uploadUrl` with `fields`
 *   3. POST /admin/media/direct-uploads/finalize  -> server re-validates the
 *      stored asset (size + magic bytes) and returns the MediaAssetDto.
 */
export const directUploadKindSchema = z.enum([
  "product-image",
  "dosage-form-icon",
  "space-thumbnail",
  "medical-attachment",
]);

export const createDirectUploadRequestSchema = z.object({
  kind: directUploadKindSchema,
  fileName: z.string().trim().min(1).max(255),
  byteSize: z.number().int().positive(),
});

export const directUploadDtoSchema = z.object({
  uploadUrl: z.string().url(),
  fields: z.record(z.string()),
  publicId: z.string(),
  uploadToken: z.string(),
  expiresAt: isoDateStringSchema,
});

export const finalizeDirectUploadRequestSchema = z.object({
  kind: directUploadKindSchema,
  publicId: z.string().min(1).max(300),
  uploadToken: z.string().min(1).max(500),
});

export const mediaApi = makeApi([
  {
    method: "post",
    path: "/api/v1/admin/media",
    alias: "uploadMedia",
    description:
      "Upload a product image (PNG or JPEG, <=5MB). Multipart form-data with a single `file` field.",
    requestFormat: "form-data",
    parameters: [],
    response: uploadMediaResponseSchema,
  },
  {
    method: "post",
    path: "/api/v1/admin/media/direct-uploads",
    alias: "createDirectUpload",
    parameters: [
      { name: "body", type: "Body", schema: createDirectUploadRequestSchema },
    ],
    response: dataResponseSchema(directUploadDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/media/direct-uploads/finalize",
    alias: "finalizeDirectUpload",
    parameters: [
      { name: "body", type: "Body", schema: finalizeDirectUploadRequestSchema },
    ],
    response: uploadMediaResponseSchema,
  },
  {
    method: "post",
    path: "/api/v1/admin/media/medical-attachments",
    alias: "uploadMedicalAttachment",
    description:
      "Upload a medical information attachment (PNG, JPEG, PDF, DOC, DOCX, TXT, or CSV, <=5MB). Multipart form-data with a single `file` field.",
    requestFormat: "form-data",
    parameters: [],
    response: uploadMediaResponseSchema,
  },
]);

export type DirectUploadKind = z.infer<typeof directUploadKindSchema>;
export type CreateDirectUploadRequest = z.infer<typeof createDirectUploadRequestSchema>;
export type DirectUploadDto = z.infer<typeof directUploadDtoSchema>;
export type FinalizeDirectUploadRequest = z.infer<typeof finalizeDirectUploadRequestSchema>;
export type MediaAssetIdParam = z.infer<typeof mediaAssetIdParamSchema>;
export type MediaAssetDto = z.infer<typeof mediaAssetDtoSchema>;
export type UploadMediaResponse = z.infer<typeof uploadMediaResponseSchema>;
