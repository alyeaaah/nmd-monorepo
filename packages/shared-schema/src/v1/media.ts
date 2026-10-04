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
    path: "/api/v1/admin/media/medical-attachments",
    alias: "uploadMedicalAttachment",
    description:
      "Upload a medical information attachment (PNG, JPEG, PDF, DOC, DOCX, TXT, or CSV, <=5MB). Multipart form-data with a single `file` field.",
    requestFormat: "form-data",
    parameters: [],
    response: uploadMediaResponseSchema,
  },
]);

export type MediaAssetIdParam = z.infer<typeof mediaAssetIdParamSchema>;
export type MediaAssetDto = z.infer<typeof mediaAssetDtoSchema>;
export type UploadMediaResponse = z.infer<typeof uploadMediaResponseSchema>;
