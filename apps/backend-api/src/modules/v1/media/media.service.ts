import crypto from "node:crypto";
import path from "node:path";
import { existingEditorialUpload, registerEditorialUpload } from "./media-registry.service";
import { env } from "../../../config/env";
import { createProductImageReceipt, isSafeProductImageUrl } from "./product-image-receipt";
import { prisma } from "../../../config/prisma";
import { DOSAGE_FORM_ICON_MAX_DIMENSION } from "@repo/shared-schema";
import type {
  CreateDirectUploadRequest,
  DirectUploadDto,
  DirectUploadKind,
  FinalizeDirectUploadRequest,
  MediaAssetDto,
} from "@repo/shared-schema";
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

export function toMediaAssetDto(result: UploadResult): MediaAssetDto {
  return {
    ...(result.assetId ? { assetId: result.assetId } : {}),
    ...(result.productImageReceipt ? { productImageReceipt: result.productImageReceipt } : {}),
    publicId: result.publicId,
    url: result.secureUrl,
    format: result.format,
    byteSize: result.bytes,
    createdAt: (result.createdAt ?? new Date()).toISOString(),
  };
}

export const mediaService = {
  /**
   * Upload a validated image buffer to Cloudinary under the configured folder
   * (`NMDC/FEED/UPLOADS`) and return its public id + secure delivery URL. No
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


  async destroy(publicId: string): Promise<void> {
    if (await prisma.mediaAsset.findUnique({where:{provider_publicId:{provider:"cloudinary",publicId}}})) {
      throw new MediaServiceError(409,"Use the editorial media deletion guard");
    }
    await storageAdapter.destroy(publicId);
  },

  createDirectUpload(input: CreateDirectUploadRequest, actorId: string): DirectUploadDto {
    assertWithinSizeLimit(input.byteSize);
    const target = directUploadTarget(input.fileName);
    const publicId = input.kind === "news-image"
      ? `${env.CLOUDINARY_UPLOAD_FOLDER}/editorial/${Date.now()}-${filenameStem(input.fileName).slice(0,80)}-${crypto.randomUUID()}.${target.extension}`
      : `${env.CLOUDINARY_UPLOAD_FOLDER}/${cloudinaryFilename(input.fileName,target.extension)}`;
    if (publicId.length > 255) throw new MediaServiceError(400,"Upload file name or folder is too long");
    const expiresAt = new Date(Date.now() + DIRECT_UPLOAD_TTL_MS);
    const { uploadUrl, fields } = storageAdapter.signDirectUpload({
      publicId,
      resourceType: target.resourceType,
      allowedFormats: target.resourceType === "image" ? ["png", "jpg"] : undefined,
    });

    return {
      uploadUrl,
      fields,
      publicId,
      uploadToken: signUploadToken({
        kind: input.kind,
        actorId,
        publicId,
        resourceType: target.resourceType,
        extension: target.extension,
        expiresAt: expiresAt.getTime(),
      }),
      expiresAt: expiresAt.toISOString(),
    };
  },

  /**
   * Re-validates what actually landed in Cloudinary (size from the Admin API,
   * type from the stored bytes) before the asset is handed back to the caller.
   * Anything invalid is deleted.
   */
  async finalizeDirectUpload(
    input: FinalizeDirectUploadRequest,
    actorId: string,
  ): Promise<UploadResult> {
    const claims = verifyUploadToken(input.uploadToken);
    if (!claims || claims.kind !== input.kind || claims.publicId !== input.publicId || claims.actorId !== actorId) {
      throw new MediaServiceError(400, "Invalid or expired upload token");
    }

    const editorial = claims.kind === "news-image";
    if (editorial) {
      const registered = await existingEditorialUpload(claims.publicId,actorId);
      if (registered) return registered;
    }
    const asset = await storageAdapter.findResource(claims.publicId, claims.resourceType);
    if (!asset) throw new MediaServiceError(400, "Upload not found; upload the file first");
    if (asset.publicId !== claims.publicId) throw new MediaServiceError(502,"Storage returned a different asset identity");
    if (editorial) {
      try {
        const url=new URL(asset.secureUrl);
        if(url.protocol!=="https:"||url.username||url.password||Buffer.byteLength(asset.secureUrl,"utf8")>2048) throw Error("invalid");
      }catch{throw new MediaServiceError(502,"Storage returned an invalid media URL");}
    }

    if (!Number.isInteger(asset.bytes) || asset.bytes <= 0 || asset.bytes > env.MEDIA_MAX_BYTES) {
      if (editorial) return registerEditorialUpload(asset,actorId,{
        status:asset.bytes > env.MEDIA_MAX_BYTES ? 413 : 400,
        message:asset.bytes > env.MEDIA_MAX_BYTES ? `File exceeds ${Math.floor(env.MEDIA_MAX_BYTES / 1024 / 1024)}MB limit` : "Uploaded file is empty or invalid",
      });
      await storageAdapter.destroy(asset.publicId, claims.resourceType);
      assertWithinSizeLimit(asset.bytes);
      throw new MediaServiceError(400, "Uploaded file is empty");
    }

    let head: Buffer;
    try {
      head = await storageAdapter.readHead(asset.secureUrl, 512);
    } catch {
      // A transient read error is not proof of invalid bytes. A concurrent
      // editorial finalize might already have verified and linked this asset.
      if (editorial) {
        const registered = await existingEditorialUpload(claims.publicId,actorId);
        if (registered) return registered;
      } else await storageAdapter.destroy(asset.publicId, claims.resourceType);
      throw new MediaServiceError(502, "Could not verify uploaded image. Please retry.");
    }
    const format = sniffDirectUploadFormat(claims.extension, head);
    if (!format) {
      if (editorial) return registerEditorialUpload(asset,actorId,{status:415,message:"Only PNG and JPEG images are allowed"});
      await storageAdapter.destroy(asset.publicId, claims.resourceType);
      throw new MediaServiceError(415, "Only PNG and JPEG images are allowed");
    }

    if (claims.kind === "dosage-form-icon") {
      await assertIconDimensions(asset, claims.resourceType);
    }

    if (editorial) return registerEditorialUpload({...asset,format},actorId);
    if (claims.kind === "product-image") {
      if (!isSafeProductImageUrl(asset.secureUrl) || Buffer.byteLength(asset.secureUrl, "utf8") > 2048) {
        throw new MediaServiceError(502, "Storage returned an invalid product image URL");
      }
      return {...asset,format,productImageReceipt:createProductImageReceipt(actorId,asset.publicId,asset.secureUrl)};
    }
    return { ...asset, format };
  },
};

/** Dosage form icons are small glyphs: refuse anything above 128x128. */
async function assertIconDimensions(
  asset: UploadResult,
  resourceType: StorageResourceType,
) {
  const max = DOSAGE_FORM_ICON_MAX_DIMENSION;
  if (
    asset.width === undefined ||
    asset.height === undefined ||
    asset.width > max ||
    asset.height > max
  ) {
    await storageAdapter.destroy(asset.publicId, resourceType);
    throw new MediaServiceError(
      400,
      `Icon must be at most ${max}x${max} pixels`,
    );
  }
}

const DIRECT_UPLOAD_TTL_MS = 15 * 60 * 1000;
const IMAGE_EXTENSIONS: Record<string, string> = { ".png": "png", ".jpg": "jpg", ".jpeg": "jpg" };

function assertWithinSizeLimit(bytes: number) {
  if (bytes > env.MEDIA_MAX_BYTES) {
    throw new MediaServiceError(
      413,
      `File exceeds ${Math.floor(env.MEDIA_MAX_BYTES / 1024 / 1024)}MB limit`,
    );
  }
}

function directUploadTarget(
  fileName: string,
): { resourceType: StorageResourceType; extension: string } {
  const extension = extensionFromName(fileName);
  const imageExtension = IMAGE_EXTENSIONS[extension];
  if (imageExtension) return { resourceType: "image", extension: imageExtension };
  throw new MediaServiceError(
    415,
    "Only PNG and JPEG images are allowed",
  );
}

function sniffDirectUploadFormat(
  extension: string,
  head: Buffer,
): string | null {
  const image = sniffImageType(head);
  if (image) {
    const format = image === "image/png" ? "png" : "jpg";
    return format === extension ? format : null;
  }
  return null;
}

type UploadTokenClaims = {
  kind: DirectUploadKind;
  actorId: string;
  publicId: string;
  resourceType: StorageResourceType;
  extension: string;
  expiresAt: number;
};

function uploadTokenMac(payload: string) {
  return crypto
    .createHmac("sha256", env.JWT_SECRET)
    .update(`media-direct-upload:${payload}`)
    .digest("base64url");
}

function signUploadToken(claims: UploadTokenClaims) {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${payload}.${uploadTokenMac(payload)}`;
}

function verifyUploadToken(token: string): UploadTokenClaims | null {
  const [payload, mac] = token.split(".");
  if (!payload || !mac) return null;
  const expected = Buffer.from(uploadTokenMac(payload));
  const actual = Buffer.from(mac);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return null;
  }
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString()) as UploadTokenClaims;
    return claims.expiresAt > Date.now() ? claims : null;
  } catch {
    return null;
  }
}
