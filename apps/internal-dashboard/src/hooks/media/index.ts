import type { MediaAssetDto } from "@repo/shared-schema/v1";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { MediaApiEndpoints } from "./endpoints";
import {
  validateImageFile,
  validateMedicalAttachmentFile,
  type UploadImageError,
  type UploadMedicalAttachmentError,
} from "./validation";

export {
  ACCEPTED_MEDICAL_ATTACHMENT_TYPES,
  MAX_IMAGE_BYTES,
  ACCEPTED_IMAGE_TYPES,
  validateImageFile,
  validateMedicalAttachmentFile,
} from "./validation";
export type {
  UploadImageError,
  UploadMedicalAttachmentError,
} from "./validation";

export const MediaApiClient =
  createAuthenticatedZodiosClient(MediaApiEndpoints);

/**
 * Upload a single image through the backend. The API validates the bytes and
 * uploads to Cloudinary using server-side credentials, so the dashboard never
 * talks to Cloudinary directly.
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

export async function uploadSpaceThumbnail(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<{ data: MediaAssetDto }> {
  const validationError = validateImageFile(file);
  if (validationError) throw new UploadImageFailure(validationError);

  const formData = new FormData();
  formData.append("file", file);
  const response = await MediaApiClient.axios.post<{ data: MediaAssetDto }>(
    "/api/v1/admin/media/space-thumbnails",
    formData,
    {
      onUploadProgress: (event) => {
        if (onProgress && event.total) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      },
    },
  );
  return response.data;
}

export async function uploadMedicalAttachment(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<{ data: MediaAssetDto }> {
  const validationError = validateMedicalAttachmentFile(file);
  if (validationError) {
    throw new UploadMedicalAttachmentFailure(validationError);
  }

  const formData = new FormData();
  formData.append("file", file);

  const response = await MediaApiClient.axios.post<{ data: MediaAssetDto }>(
    "/api/v1/admin/media/medical-attachments",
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

export class UploadMedicalAttachmentFailure extends Error {
  constructor(public readonly details: UploadMedicalAttachmentError) {
    super(details.message);
    this.name = "UploadMedicalAttachmentFailure";
  }
}

export function toUploadImageError(error: unknown): UploadImageError {
  if (error instanceof UploadImageFailure) return error.details;

  return {
    kind: "upload-failed",
    message: "Image upload failed. Please try again.",
  };
}

export function toUploadMedicalAttachmentError(
  error: unknown,
): UploadMedicalAttachmentError {
  if (error instanceof UploadMedicalAttachmentFailure) return error.details;

  return {
    kind: "upload-failed",
    message: "Attachment upload failed. Please try again.",
  };
}
