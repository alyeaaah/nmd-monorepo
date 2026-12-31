import { catalogApiNotFoundSchema } from "./catalog-settings";
import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

export const mediaAssetIdParamSchema = z.string().min(1);

export const mediaAssetDtoSchema = z.object({
  assetId: z.string().uuid().optional(), // Registered editorial uploads only.
  productImageReceipt: z.string().optional(), // Only finalized direct product-image uploads.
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
  "news-image",
  "dosage-form-icon",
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
  uploadToken: z.string().min(1).max(1000),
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
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: uploadMediaResponseSchema,
  },
  {
    method: "post",
    path: "/api/v1/admin/media/direct-uploads",
    alias: "createDirectUpload",
    parameters: [
      { name: "body", type: "Body", schema: createDirectUploadRequestSchema },
    ],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(directUploadDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/media/direct-uploads/finalize",
    alias: "finalizeDirectUpload",
    parameters: [
      { name: "body", type: "Body", schema: finalizeDirectUploadRequestSchema },
    ],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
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

export const editorialMediaIdSchema = z.string().uuid();
export const editorialMediaStatusSchema = z.enum(["ACTIVE", "DELETING", "DELETE_FAILED", "DELETED"]);
export const editorialMediaPageSchema = z.object({
  cursor: editorialMediaIdSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict();
export const editorialMediaSearchSchema = editorialMediaPageSchema.extend({
  q: z.string().trim().min(1).max(100).optional(),
  status: editorialMediaStatusSchema.optional(),
});
const optionalMetadata = (max: number) => z.string().trim().max(max).transform(v => v || null).nullable().optional();
export const editorialMediaMetadataSchema = z.object({
  rights: optionalMetadata(1000),
  credit: optionalMetadata(300),
}).strict().refine(v => v.rights !== undefined || v.credit !== undefined, "Supply rights or credit");
export const editorialMediaAssetSchema = mediaAssetDtoSchema.extend({
  id: editorialMediaIdSchema, provider: z.string(), resourceType: z.string(),
  rights: z.string().nullable(), credit: z.string().nullable(), verified: z.boolean(),
  status: editorialMediaStatusSchema, updatedAt: isoDateStringSchema,
  usageCount: z.number().int().nonnegative(),
});
export const editorialMediaUsageSchema = z.object({
  id: editorialMediaIdSchema, newsId: z.string(), version: z.number().int().positive(),
  placement: z.enum(["COVER","GALLERY","INLINE"]), ordinal: z.number().int().nonnegative(),
  title: z.string(), reviewState: z.string(), isLive: z.boolean(), storyDeleted: z.boolean(),
  resolved: z.boolean(), sourceUrl: z.string(),
});
export const editorialMediaListSchema = z.object({
  data: z.array(editorialMediaAssetSchema), nextCursor: editorialMediaIdSchema.nullable(),
});
export const editorialMediaUsageListSchema = z.object({
  data: z.array(editorialMediaUsageSchema), nextCursor: editorialMediaIdSchema.nullable(),
});
export const editorialMediaApi = makeApi([
  { method:"get", path:"/api/v1/admin/media/assets", alias:"listEditorialMedia",
    parameters: [{name:"cursor",type:"Query",schema:editorialMediaSearchSchema.shape.cursor},{name:"limit",type:"Query",schema:editorialMediaSearchSchema.shape.limit},{name:"q",type:"Query",schema:editorialMediaSearchSchema.shape.q},{name:"status",type:"Query",schema:editorialMediaSearchSchema.shape.status}], response:editorialMediaListSchema },
  { method:"get", path:"/api/v1/admin/media/assets/:id", alias:"getEditorialMedia",
    parameters:[{name:"id",type:"Path",schema:editorialMediaIdSchema}],response:dataResponseSchema(editorialMediaAssetSchema) },
  { method:"get",path:"/api/v1/admin/media/assets/:id/usage",alias:"getEditorialMediaUsage",
    parameters:[{name:"id",type:"Path",schema:editorialMediaIdSchema},{name:"cursor",type:"Query",schema:editorialMediaPageSchema.shape.cursor},{name:"limit",type:"Query",schema:editorialMediaPageSchema.shape.limit}],response:editorialMediaUsageListSchema },
  { method:"patch",path:"/api/v1/admin/media/assets/:id",alias:"updateEditorialMedia",
    parameters:[{name:"id",type:"Path",schema:editorialMediaIdSchema},{name:"body",type:"Body",schema:editorialMediaMetadataSchema}],response:dataResponseSchema(editorialMediaAssetSchema) },
  { method:"delete",path:"/api/v1/admin/media/assets/:id",alias:"deleteEditorialMedia",
    parameters:[{name:"id",type:"Path",schema:editorialMediaIdSchema}],response:dataResponseSchema(editorialMediaAssetSchema) },
]);
export type EditorialMediaSearch = z.infer<typeof editorialMediaSearchSchema>;
export type EditorialMediaPage = z.infer<typeof editorialMediaPageSchema>;
export type EditorialMediaMetadata = z.infer<typeof editorialMediaMetadataSchema>;
export type EditorialMediaAsset = z.infer<typeof editorialMediaAssetSchema>;
