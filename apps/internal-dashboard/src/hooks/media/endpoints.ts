import { makeEndpoint } from "@zodios/core";
import {
  confirmUploadRequestSchema,
  dataResponseSchema,
  mediaAssetDtoSchema,
  signedUploadRequestSchema,
  signedUploadResponseSchema,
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

export const CreateSignedUploadApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/media/signature",
  alias: "createSignedUpload",
  parameters: [
    { name: "body", type: "Body", schema: signedUploadRequestSchema },
  ],
  response: signedUploadResponseSchema,
});

export const ConfirmUploadApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/media/confirm",
  alias: "confirmUpload",
  parameters: [
    { name: "body", type: "Body", schema: confirmUploadRequestSchema },
  ],
  response: dataResponseSchema(mediaAssetDtoSchema),
});

export const MediaApiEndpoints = [
  UploadMediaApi,
  CreateSignedUploadApi,
  ConfirmUploadApi,
] satisfies [
  typeof UploadMediaApi,
  typeof CreateSignedUploadApi,
  typeof ConfirmUploadApi,
];
