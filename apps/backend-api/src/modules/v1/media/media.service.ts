import crypto from "node:crypto";
import path from "node:path";
import { env } from "../../../config/env";
import type { MediaAssetDto } from "@repo/shared-schema";
import {
  storageAdapter,
  type StorageResourceType,
  type UploadResult,
} from "./storage-adapter";

export class MediaServiceError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const ALLOWED_MIME = new Set(["image/png", "image/jpeg"]);
const ALLOWED_DOCUMENT_EXTENSIONS = new Set([
  ".pdf",
  ".txt",
  ".csv",
  ".doc",
  ".docx",
]);

/**
 * Detect the real image type from the file's magic bytes, independent of the
 * client-supplied MIME type or extension. This prevents content-type spoofing.
 */
export function sniffImageType(
  buffer: Buffer,
): "image/png" | "image/jpeg" | null {
  if (buffer.length < 4) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  return null;
}

function extensionFromName(originalName: string | undefined) {
  return path.extname(originalName ?? "").toLowerCase();
}

function filenameStem(originalName: string | undefined) {
  const parsed = path.parse(originalName ?? "");
  const stem = parsed.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return stem || "upload";
}

function randomAlphaNumeric(length: number) {
  const alphabet = "0123456789abcdefghijklmnopqrstuvwxyz";
  let value = "";

  for (let index = 0; index < length; index += 1) {
    value += alphabet[crypto.randomInt(alphabet.length)];
  }

  return value;
}

function cloudinaryFilename(originalName: string | undefined, extension: string) {
  return `${Date.now()}-${filenameStem(originalName)}-${randomAlphaNumeric(
    4,
  )}.${extension}`;
}

function documentFormat(extension: string) {
  return extension.replace(".", "");
}

function isPdf(buffer: Buffer) {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46
  );
}

function isZipBasedOfficeDocument(buffer: Buffer) {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  );
}

function isLegacyOfficeDocument(buffer: Buffer) {
  return (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0 &&
    buffer[4] === 0xa1 &&
    buffer[5] === 0xb1 &&
    buffer[6] === 0x1a &&
    buffer[7] === 0xe1
  );
}

function isTextLike(buffer: Buffer) {
  if (buffer.includes(0)) return false;
  return buffer.every((byte) => {
    if (byte === 0x09 || byte === 0x0a || byte === 0x0d) return true;
    return byte >= 0x20 && byte <= 0x7e;
  });
}

function sniffDocumentFormat(
  originalName: string | undefined,
  buffer: Buffer,
): string | null {
  const extension = extensionFromName(originalName);
  if (!ALLOWED_DOCUMENT_EXTENSIONS.has(extension)) return null;

  if (extension === ".pdf") return isPdf(buffer) ? "pdf" : null;
  if (extension === ".docx") {
    return isZipBasedOfficeDocument(buffer) ? "docx" : null;
  }
  if (extension === ".doc") {
    return isLegacyOfficeDocument(buffer) ? "doc" : null;
  }
  if (extension === ".txt" || extension === ".csv") {
    return isTextLike(buffer) ? documentFormat(extension) : null;
  }

  return null;
}

export function toMediaAssetDto(result: UploadResult): MediaAssetDto {
  return {
    publicId: result.publicId,
    url: result.secureUrl,
    format: result.format,
    byteSize: result.bytes,
    createdAt: new Date().toISOString(),
  };
}

export const mediaService = {
  /**
   * Upload a validated image buffer to Cloudinary under the configured folder
   * (`GUE/DEXA/UPLOADS`) and return its public id + secure delivery URL. No
   * DB row is persisted; the Cloudinary public id is the opaque reference.
   */
  async upload(
    originalName: string | undefined,
    buffer: Buffer,
  ): Promise<UploadResult> {
    return this.uploadImage(originalName, buffer);
  },

  async uploadImage(
    originalName: string | undefined,
    buffer: Buffer,
  ): Promise<UploadResult> {
    if (buffer.length === 0) {
      throw new MediaServiceError(400, "Uploaded file is empty");
    }
    if (buffer.length > env.MEDIA_MAX_BYTES) {
      throw new MediaServiceError(
        413,
        `File exceeds ${Math.floor(env.MEDIA_MAX_BYTES / 1024 / 1024)}MB limit`,
      );
    }

    const mimeType = sniffImageType(buffer);
    if (!mimeType) {
      throw new MediaServiceError(415, "Only PNG and JPEG images are allowed");
    }
    if (!ALLOWED_MIME.has(mimeType)) {
      throw new MediaServiceError(415, "Only PNG and JPEG images are allowed");
    }

    const extension = mimeType === "image/png" ? "png" : "jpg";
    const publicId = cloudinaryFilename(originalName, extension);

    return storageAdapter.upload({
      buffer,
      publicId,
      resourceType: "image",
    });
  },

  async uploadMedicalAttachment(
    originalName: string | undefined,
    buffer: Buffer,
  ): Promise<UploadResult> {
    if (buffer.length === 0) {
      throw new MediaServiceError(400, "Uploaded file is empty");
    }
    if (buffer.length > env.MEDIA_MAX_BYTES) {
      throw new MediaServiceError(
        413,
        `File exceeds ${Math.floor(env.MEDIA_MAX_BYTES / 1024 / 1024)}MB limit`,
      );
    }

    const imageMimeType = sniffImageType(buffer);
    if (imageMimeType) {
      const extension = imageMimeType === "image/png" ? "png" : "jpg";
      const publicId = cloudinaryFilename(originalName, extension);

      return storageAdapter.upload({
        buffer,
        publicId,
        resourceType: "image",
      });
    }

    const format = sniffDocumentFormat(originalName, buffer);
    if (!format) {
      throw new MediaServiceError(
        415,
        "Only PNG, JPEG, PDF, DOC, DOCX, TXT, and CSV files are allowed",
      );
    }

    const publicId = cloudinaryFilename(originalName, format);
    const resourceType: StorageResourceType = "raw";

    const asset = await storageAdapter.upload({
      buffer,
      publicId,
      resourceType,
    });
    // Cloudinary raw uploads may omit format; retain the byte-validated document format.
    return { ...asset, format };
  },

  async destroy(publicId: string): Promise<void> {
    await storageAdapter.destroy(publicId);
  },
};
