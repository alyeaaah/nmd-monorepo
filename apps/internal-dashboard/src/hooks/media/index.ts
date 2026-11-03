import axios from "axios";
import type {
  DirectUploadDto,
  DirectUploadKind,
  MediaAssetDto,
} from "@repo/shared-schema/v1";
import { DOSAGE_FORM_ICON_MAX_DIMENSION } from "@repo/shared-schema";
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

/** Reads an image's pixel size in the browser before it is uploaded. */
export function readImageDimensions(
  file: File,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("The file is not a readable image."));
    };
    image.src = url;
  });
}

/**
 * Dosage form icons: PNG/JPEG up to DOSAGE_FORM_ICON_MAX_DIMENSION px on each
 * side. Checked here for fast feedback; the API re-checks after upload.
 */
export async function validateDosageFormIcon(
  file: File,
): Promise<UploadImageError | null> {
  const typeOrSize = validateImageFile(file);
  if (typeOrSize) return typeOrSize;
  const max = DOSAGE_FORM_ICON_MAX_DIMENSION;
  try {
    const { width, height } = await readImageDimensions(file);
    if (width > max || height > max) {
      return {
        kind: "invalid-type",
        message: `Icon must be at most ${max}x${max} px (this one is ${width}x${height}).`,
      };
    }
  } catch {
    return { kind: "invalid-type", message: "The file is not a readable image." };
  }
  return null;
}

export async function uploadDosageFormIcon(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<{ data: MediaAssetDto }> {
  const validationError = await validateDosageFormIcon(file);
  if (validationError) throw new UploadImageFailure(validationError);
  return directUpload("dosage-form-icon", file, onProgress);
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
