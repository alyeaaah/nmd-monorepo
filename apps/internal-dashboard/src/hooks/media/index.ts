import type { MediaAssetDto } from "@repo/shared-schema/v1";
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
 * Upload a single image file to the media endpoint and resolve the returned
 * Cloudinary asset. Validation of type and size happens here (before the
 * network request) so rejected files never reach the backend.
 */
export async function uploadProductImage(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<{ data: MediaAssetDto }> {
  const validationError = validateImageFile(file);
  if (validationError) throw new UploadImageFailure(validationError);

  const formData = new FormData();
  formData.append("file", file);

  const response = await MediaApiClient.axios.post<{ data: MediaAssetDto }>(
    "/api/v1/admin/media",
    formData,
    {
      onUploadProgress: (event) => {
        if (!onProgress || !event.total) return;
        onProgress(Math.round((event.loaded / event.total) * 100));
      },
    },
  );

  return response.data;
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
