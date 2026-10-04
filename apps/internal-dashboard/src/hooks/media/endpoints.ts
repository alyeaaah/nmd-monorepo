import { makeEndpoint } from "@zodios/core";
import {
  dataResponseSchema,
  mediaAssetDtoSchema,
} from "@repo/shared-schema";

/**
 * Upload endpoint. The actual multipart request is performed via the
 * authenticated axios instance in `./index.ts` (see `uploadProductImage`);
 * this endpoint exists so the media client shares the same typed API surface
 * and auth interceptor as the other dashboard clients.
 */
export const UploadMediaApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/media",
  alias: "uploadMedia",
  requestFormat: "form-data",
  parameters: [],
  response: dataResponseSchema(mediaAssetDtoSchema),
});

export const UploadMedicalAttachmentApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/media/medical-attachments",
  alias: "uploadMedicalAttachment",
  requestFormat: "form-data",
  parameters: [],
  response: dataResponseSchema(mediaAssetDtoSchema),
});

export const MediaApiEndpoints = [
  UploadMediaApi,
  UploadMedicalAttachmentApi,
] satisfies [
  typeof UploadMediaApi,
  typeof UploadMedicalAttachmentApi,
];
