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
 * A short-lived, server-issued upload credential. The browser uploads the file
 * directly to Cloudinary using these signed parameters; the API secret never
 * leaves the server.
 */
export const signedUploadRequestSchema = z
  .object({
    filename: z.string().trim().min(1).max(255),
    mimeType: z.enum(["image/png", "image/jpeg"]),
  })
  .strict();

export const signedUploadResponseSchema = dataResponseSchema(
  z.object({
    signature: z.string(),
    timestamp: z.number().int().positive(),
    apiKey: z.string(),
    cloudName: z.string(),
    folder: z.string(),
    publicId: z.string(),
    resourceType: z.literal("image"),
    allowedFormats: z.array(z.enum(["png", "jpg"])),
    maxBytes: z.number().int().positive(),
    uploadUrl: z.string().url(),
    expiresAt: isoDateStringSchema,
  }),
);

/**
 * Payload sent by the browser after a direct Cloudinary upload completes, so
 * the server can verify the upload signature + folder before persisting the
 * public id alongside the secure URL. `publicId` and `version` are the values
 * returned in the Cloudinary upload response.
 */
export const confirmUploadRequestSchema = z
  .object({
    publicId: z.string().min(1),
    version: z.number().int().positive(),
    signature: z.string().min(1),
  })
  .strict();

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
    path: "/api/v1/admin/media/signature",
    alias: "createSignedUpload",
    description:
      "Issue a short-lived signed Cloudinary upload credential for a direct browser upload.",
    parameters: [
      { name: "body", type: "Body", schema: signedUploadRequestSchema },
    ],
    response: signedUploadResponseSchema,
  },
  {
    method: "post",
    path: "/api/v1/admin/media/confirm",
    alias: "confirmUpload",
    description:
      "Verify a completed direct Cloudinary upload signature and folder before persistence.",
    parameters: [
      { name: "body", type: "Body", schema: confirmUploadRequestSchema },
    ],
    response: dataResponseSchema(mediaAssetDtoSchema),
  },
]);

export type MediaAssetIdParam = z.infer<typeof mediaAssetIdParamSchema>;
export type MediaAssetDto = z.infer<typeof mediaAssetDtoSchema>;
export type UploadMediaResponse = z.infer<typeof uploadMediaResponseSchema>;
export type SignedUploadRequest = z.infer<typeof signedUploadRequestSchema>;
export type SignedUploadResponse = z.infer<typeof signedUploadResponseSchema>;
export type ConfirmUploadRequest = z.infer<typeof confirmUploadRequestSchema>;
