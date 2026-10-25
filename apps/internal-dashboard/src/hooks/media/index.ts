import axios from "axios";
import type {
  DirectUploadDto,
  DirectUploadKind,
  MediaAssetDto,
} from "@repo/shared-schema/v1";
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
 * Direct-to-Cloudinary upload: the API signs the request, the browser sends
 * the bytes straight to Cloudinary (no serverless body-size limit, no bytes
 * through our functions), then the API re-validates what was stored.
 */
async function directUpload(
  kind: DirectUploadKind,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<{ data: MediaAssetDto }> {
  const signed = await MediaApiClient.axios.post<{ data: DirectUploadDto }>(
    "/api/v1/admin/media/direct-uploads",
    { kind, fileName: file.name, byteSize: file.size },
  );
  const { uploadUrl, fields, publicId, uploadToken } = signed.data.data;

  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  form.append("file", file);
  await axios.post(uploadUrl, form, {
    withCredentials: false,
    onUploadProgress: (event) => {
      if (!onProgress || !event.total) return;
      // Reserve the last few percent for server-side verification.
      onProgress(Math.min(95, Math.round((event.loaded / event.total) * 95)));
    },
  });

  const finalized = await MediaApiClient.axios.post<{ data: MediaAssetDto }>(
    "/api/v1/admin/media/direct-uploads/finalize",
    { kind, publicId, uploadToken },
  );
  onProgress?.(100);
  return finalized.data;
}

export async function uploadProductImage(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<{ data: MediaAssetDto }> {
  const validationError = validateImageFile(file);
  if (validationError) throw new UploadImageFailure(validationError);
  return directUpload("product-image", file, onProgress);
}

export async function uploadSpaceThumbnail(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<{ data: MediaAssetDto }> {
  const validationError = validateImageFile(file);
  if (validationError) throw new UploadImageFailure(validationError);
  return directUpload("space-thumbnail", file, onProgress);
}

export async function uploadMedicalAttachment(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<{ data: MediaAssetDto }> {
  const validationError = validateMedicalAttachmentFile(file);
  if (validationError) {
    throw new UploadMedicalAttachmentFailure(validationError);
  }
  return directUpload("medical-attachment", file, onProgress);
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
