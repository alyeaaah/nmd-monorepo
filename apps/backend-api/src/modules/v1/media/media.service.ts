import crypto from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { env } from "../../../config/env";
import type { MediaAssetDto } from "@repo/shared-schema";
import { storageAdapter, type UploadResult } from "./storage-adapter";

export class MediaServiceError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const ALLOWED_MIME = new Set(["image/png", "image/jpeg"]);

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
    const publicId = crypto.randomUUID();

    return storageAdapter.upload({
      buffer,
      publicId: `${publicId}.${extension}`,
    });
  },

  async destroy(publicId: string): Promise<void> {
    await storageAdapter.destroy(publicId);
  },

  /**
   * Resolve a confirmed direct upload (already verified by signature + folder)
   * into a media asset DTO. The secure delivery URL is derived from the public
   * id; no bytes are uploaded through the API.
   */
  async confirmUpload(publicId: string): Promise<MediaAssetDto> {
    const secureUrl = cloudinary.url(publicId, {
      secure: true,
      type: "upload",
      resource_type: "image",
    });

    const format = publicId.split(".").pop() ?? "jpg";

    return {
      publicId,
      url: secureUrl,
      format,
      byteSize: 0,
      createdAt: new Date().toISOString(),
    };
  },
};
