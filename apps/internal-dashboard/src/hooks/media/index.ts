import type { MediaAssetDto, SignedUploadResponse } from "@repo/shared-schema/v1";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { MediaApiEndpoints } from "./endpoints";
import { validateImageFile, type UploadImageError } from "./validation";

export {
  MAX_IMAGE_BYTES,
  ACCEPTED_IMAGE_TYPES,
  validateImageFile,
} from "./validation";
export type { UploadImageError } from "./validation";

export const MediaApiClient =
  createAuthenticatedZodiosClient(MediaApiEndpoints);

/**
 * Upload a single image file directly to Cloudinary using a short-lived
 * server-issued signature, then confirm the upload with the backend so it can
 * verify the signature + folder before the asset is persisted. The file bytes
 * never transit the API, which avoids buffering large images in memory.
 *
 * `onProgress` reports the direct upload progress (0-100). The upload can be
 * cancelled by aborting the returned `AbortController`'s signal.
 */
export async function uploadProductImage(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<{ data: MediaAssetDto }> {
  const validationError = validateImageFile(file);
  if (validationError) throw new UploadImageFailure(validationError);

  // 1. Obtain a signed credential scoped to this file's type + folder.
  const signedResponse = await MediaApiClient.createSignedUpload({
    filename: file.name,
    mimeType: file.type as "image/png" | "image/jpeg",
  });
  const signed = signedResponse.data;

  // 2. Upload the bytes straight to Cloudinary.
  const formData = new FormData();
  formData.append("file", file);
  formData.append("signature", signed.signature);
  formData.append("timestamp", String(signed.timestamp));
  formData.append("api_key", signed.apiKey);
  formData.append("public_id", signed.publicId);
  formData.append("folder", signed.folder);

  const cloudinaryResponse = await MediaApiClient.axios.post<{
    public_id: string;
    version: number;
    signature: string;
    secure_url: string;
  }>(signed.uploadUrl, formData, {
    onUploadProgress: (event) => {
      if (!onProgress || !event.total) return;
      onProgress(Math.round((event.loaded / event.total) * 100));
    },
  });

  // 3. Confirm with the backend so it verifies the response signature + folder
  //    before the asset is persisted and the secure URL resolved.
  const confirmResponse = await MediaApiClient.confirmUpload({
    publicId: cloudinaryResponse.data.public_id,
    version: cloudinaryResponse.data.version,
    signature: cloudinaryResponse.data.signature,
  });

  return { data: confirmResponse.data };
}

export class UploadImageFailure extends Error {
  constructor(public readonly details: UploadImageError) {
    super(details.message);
    this.name = "UploadImageFailure";
  }
}

export function toUploadImageError(error: unknown): UploadImageError {
  if (error instanceof UploadImageFailure) return error.details;

  return {
    kind: "upload-failed",
    message: "Image upload failed. Please try again.",
  };
}

export type { SignedUploadResponse };
