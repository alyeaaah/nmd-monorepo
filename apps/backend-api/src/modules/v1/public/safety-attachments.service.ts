import crypto from "node:crypto";
import path from "node:path";
import {
  SAFETY_ATTACHMENT_MAX_BYTES,
  type CreateSafetyUploadRequest,
  type SafetyAttachmentDownloadDto,
  type SafetyUploadDto,
} from "@repo/shared-schema";
import { env } from "../../../config/env";
import { prisma } from "../../../config/prisma";
import { sniffImageType } from "../media/media.service";
import {
  storageAdapter,
  type StorageResourceType,
} from "../media/storage-adapter";

/**
 * Supporting files for public safety reports.
 *
 * Flow: the browser asks for a signed upload slot (captcha + rate limit),
 * uploads the bytes straight to Cloudinary (files can exceed the 4.5MB
 * serverless request limit), then submits the report with the returned
 * upload tokens. On submit every file is re-checked against what Cloudinary
 * actually stored before it is attached.
 *
 * Files hold patient health data, so they are stored with delivery type
 * "authenticated": no public URL works; admins get short-lived links.
 */

export class SafetyAttachmentError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

type AttachmentFormat = "pdf" | "jpg" | "png";

type UploadClaims = {
  publicId: string;
  resourceType: StorageResourceType;
  format: AttachmentFormat;
  fileName: string;
  expiresAt: number;
};

export type ClaimedAttachment = {
  storagePublicId: string;
  resourceType: StorageResourceType;
  format: AttachmentFormat;
  fileName: string;
  bytes: number;
};

// Long enough to finish step 2 of the form after picking a file.
const UPLOAD_TOKEN_TTL_MS = 60 * 60 * 1000;
const DOWNLOAD_LINK_TTL_MS = 5 * 60 * 1000;
/** Uploads never attached to a report are deleted after this long. */
export const ABANDONED_UPLOAD_AGE_MS = 24 * 60 * 60 * 1000;
const DELIVERY_TYPE = "authenticated" as const;

const FORMAT_BY_EXTENSION: Record<string, AttachmentFormat> = {
  ".pdf": "pdf",
  ".jpg": "jpg",
  ".jpeg": "jpg",
  ".png": "png",
};

function storagePrefix() {
  return `${env.CLOUDINARY_UPLOAD_FOLDER}/safety-reports/`;
}

function formatFromName(fileName: string) {
  const format = FORMAT_BY_EXTENSION[path.extname(fileName).toLowerCase()];
  if (!format) {
    throw new SafetyAttachmentError(415, "Only PDF, JPG, JPEG and PNG files are allowed.");
  }
  return format;
}

/** Display name only: never used as a storage path. */
export function safeAttachmentName(fileName: string, format: AttachmentFormat) {
  const base = path
    .basename(fileName.replace(/\\/g, "/"))
    .replace(/[^\p{L}\p{N} ._()-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
  const stem = base.replace(/\.[^.]*$/, "").replace(/^\.+/, "").trim();
  return `${stem || "attachment"}.${format}`;
}

/** Real file type from the first bytes, ignoring the name and MIME type. */
export function sniffAttachmentFormat(head: Buffer): AttachmentFormat | null {
  if (head.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  const image = sniffImageType(head);
  if (image === "image/png") return "png";
  if (image === "image/jpeg") return "jpg";
  return null;
}

// Domain-separated from the dashboard's media upload tokens, so neither kind
// of token can be replayed against the other endpoint.
function tokenMac(payload: string) {
  return crypto
    .createHmac("sha256", env.JWT_SECRET)
    .update(`safety-attachment-upload:${payload}`)
    .digest("base64url");
}

export function signUploadToken(claims: UploadClaims) {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${payload}.${tokenMac(payload)}`;
}

export function verifyUploadToken(token: string): UploadClaims | null {
  const [payload, mac, extra] = token.split(".");
  if (!payload || !mac || extra !== undefined) return null;
  const expected = Buffer.from(tokenMac(payload));
  const actual = Buffer.from(mac);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return null;
  }
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString()) as UploadClaims;
    if (typeof claims.expiresAt !== "number" || claims.expiresAt <= Date.now()) return null;
    if (!claims.publicId?.startsWith(storagePrefix())) return null;
    return claims;
  } catch {
    return null;
  }
}

/** Database lookups, kept separate so tests can stub them. */
export const attachmentStore = {
  countAttached(publicIds: string[]) {
    return prisma.safetyReportAttachment.count({
      where: { storagePublicId: { in: publicIds } },
    });
  },
  async attachedIds(publicIds: string[]) {
    const rows = await prisma.safetyReportAttachment.findMany({
      where: { storagePublicId: { in: publicIds } },
      select: { storagePublicId: true },
    });
    return new Set(rows.map((row) => row.storagePublicId));
  },
};

export const safetyAttachmentService = {
  createUpload(input: CreateSafetyUploadRequest): SafetyUploadDto {
    const format = formatFromName(input.fileName);
    const resourceType: StorageResourceType = format === "pdf" ? "raw" : "image";
    // Random id: nothing from the user ends up in the storage path. Raw
    // assets keep their extension in the id, images get it from `format`.
    const id = crypto.randomUUID();
    const publicId = `${storagePrefix()}${id}${resourceType === "raw" ? ".pdf" : ""}`;
    const expiresAt = new Date(Date.now() + UPLOAD_TOKEN_TTL_MS);

    const { uploadUrl, fields } = storageAdapter.signDirectUpload({
      publicId,
      resourceType,
      deliveryType: DELIVERY_TYPE,
      ...(resourceType === "image" ? { allowedFormats: ["png", "jpg"] } : {}),
    });

    return {
      uploadUrl,
      fields,
      uploadToken: signUploadToken({
        publicId,
        resourceType,
        format,
        fileName: safeAttachmentName(input.fileName, format),
        expiresAt: expiresAt.getTime(),
      }),
      expiresAt: expiresAt.toISOString(),
    };
  },

  /**
   * Verifies every token and the stored file behind it. Throws on the first
   * problem; files that fail the size or type check are deleted.
   */
  async claim(tokens: string[]): Promise<ClaimedAttachment[]> {
    const claims = tokens.map((token) => {
      const claim = verifyUploadToken(token);
      if (!claim) {
        throw new SafetyAttachmentError(
          400,
          "An attachment upload has expired. Please remove it and upload it again.",
        );
      }
      return claim;
    });

    const publicIds = claims.map((claim) => claim.publicId);
    if (new Set(publicIds).size !== publicIds.length) {
      throw new SafetyAttachmentError(400, "The same attachment was added twice.");
    }
    const alreadyUsed = await attachmentStore.countAttached(publicIds);
    if (alreadyUsed > 0) {
      throw new SafetyAttachmentError(409, "An attachment has already been submitted.");
    }

    const attachments: ClaimedAttachment[] = [];
    for (const claim of claims) {
      const asset = await storageAdapter.findResource(
        claim.publicId,
        claim.resourceType,
        DELIVERY_TYPE,
      );
      if (!asset) {
        throw new SafetyAttachmentError(
          400,
          "An attachment did not finish uploading. Please upload it again.",
        );
      }

      if (asset.bytes <= 0 || asset.bytes > SAFETY_ATTACHMENT_MAX_BYTES) {
        await storageAdapter.destroy(claim.publicId, claim.resourceType, DELIVERY_TYPE);
        throw new SafetyAttachmentError(413, "Each file must be 5MB or smaller.");
      }

      // For images, Cloudinary's stored format must match too: a delivery URL
      // asking for another format would be transcoded and pass the byte check.
      const storedFormatMatches =
        claim.resourceType === "raw" || asset.format === claim.format;
      const head = storedFormatMatches
        ? await storageAdapter.readHead(
            storageAdapter.signedDeliveryUrl(claim.publicId, claim.resourceType, claim.format),
            16,
          )
        : null;
      if (!head || sniffAttachmentFormat(head) !== claim.format) {
        await storageAdapter.destroy(claim.publicId, claim.resourceType, DELIVERY_TYPE);
        throw new SafetyAttachmentError(415, "Only PDF, JPG, JPEG and PNG files are allowed.");
      }

      attachments.push({
        storagePublicId: claim.publicId,
        resourceType: claim.resourceType,
        format: claim.format,
        fileName: claim.fileName,
        bytes: asset.bytes,
      });
    }
    return attachments;
  },

  downloadLink(attachment: {
    storagePublicId: string;
    resourceType: string;
    format: string;
  }): SafetyAttachmentDownloadDto {
    const expiresAt = new Date(Date.now() + DOWNLOAD_LINK_TTL_MS);
    return {
      url: storageAdapter.privateDownloadUrl({
        publicId: attachment.storagePublicId,
        resourceType: attachment.resourceType === "raw" ? "raw" : "image",
        format: attachment.format,
        deliveryType: DELIVERY_TYPE,
        expiresAt,
      }),
      expiresAt: expiresAt.toISOString(),
    };
  },

  /** Deletes uploads older than the cutoff that no report references. */
  async deleteAbandonedUploads(now = new Date()) {
    const cutoff = now.getTime() - ABANDONED_UPLOAD_AGE_MS;
    let deleted = 0;

    for (const resourceType of ["image", "raw"] as const) {
      let nextCursor: string | undefined;
      do {
        const page = await storageAdapter.listResources({
          prefix: storagePrefix(),
          resourceType,
          deliveryType: DELIVERY_TYPE,
          nextCursor,
        });
        nextCursor = page.nextCursor;

        const stale = page.resources.filter((resource) => resource.createdAt.getTime() < cutoff);
        if (!stale.length) continue;
        const keep = await attachmentStore.attachedIds(
          stale.map((resource) => resource.publicId),
        );
        for (const resource of stale) {
          if (keep.has(resource.publicId)) continue;
          await storageAdapter.destroy(resource.publicId, resourceType, DELIVERY_TYPE);
          deleted += 1;
        }
      } while (nextCursor);
    }

    return { deleted };
  },
};
