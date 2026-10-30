import crypto from "node:crypto";
import path from "node:path";
import {
  SAFETY_ATTACHMENT_MAX_BYTES,
  type SafetyAttachmentDownloadDto,
  type SafetyUploadDto,
} from "@repo/shared-schema";
import { env } from "../../../config/env";
import { sniffImageType } from "./media.service";
import { storageAdapter, type StorageResourceType } from "./storage-adapter";

/**
 * Private supporting files (PDF, JPG, PNG up to 5MB) attached to records that
 * hold health data: public safety reports and HCP replies to medical requests.
 *
 * Flow: the browser asks for a signed upload slot, uploads the bytes straight
 * to Cloudinary (files can exceed the 4.5MB serverless request limit), then
 * submits the record with the returned upload tokens. On submit every file is
 * re-checked against what Cloudinary actually stored before it is attached.
 *
 * Files are stored with delivery type "authenticated": no public URL works;
 * readers get short-lived download links.
 *
 * Each scope has its own folder, token signing context and table, so a token
 * issued for one kind of record cannot be attached to another.
 */

export class PrivateAttachmentError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export type AttachmentFormat = "pdf" | "jpg" | "png";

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

/** Which stored files are already attached to a record of this scope. */
export type AttachmentStore = {
  countAttached(publicIds: string[]): Promise<number>;
  attachedIds(publicIds: string[]): Promise<Set<string>>;
};

export type AttachmentScope = {
  /** Folder under CLOUDINARY_UPLOAD_FOLDER. */
  folder: string;
  /** HMAC domain separation for upload tokens. */
  tokenContext: string;
  store: AttachmentStore;
};

// Long enough to finish writing the form after picking a file.
const UPLOAD_TOKEN_TTL_MS = 60 * 60 * 1000;
const DOWNLOAD_LINK_TTL_MS = 5 * 60 * 1000;
/** Uploads never attached to a record are deleted after this long. */
export const ABANDONED_UPLOAD_AGE_MS = 24 * 60 * 60 * 1000;
const DELIVERY_TYPE = "authenticated" as const;

const FORMAT_BY_EXTENSION: Record<string, AttachmentFormat> = {
  ".pdf": "pdf",
  ".jpg": "jpg",
  ".jpeg": "jpg",
  ".png": "png",
};

function formatFromName(fileName: string) {
  const format = FORMAT_BY_EXTENSION[path.extname(fileName).toLowerCase()];
  if (!format) {
    throw new PrivateAttachmentError(415, "Only PDF, JPG, JPEG and PNG files are allowed.");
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

/** Expiring link to one stored private file. */
export function privateDownloadLink(attachment: {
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
}

export function createPrivateAttachmentService(scope: AttachmentScope) {
  const storagePrefix = () => `${env.CLOUDINARY_UPLOAD_FOLDER}/${scope.folder}/`;

  // Also domain-separated from the dashboard's public media upload tokens.
  const tokenMac = (payload: string) =>
    crypto
      .createHmac("sha256", env.JWT_SECRET)
      .update(`${scope.tokenContext}:${payload}`)
      .digest("base64url");

  function signUploadToken(claims: UploadClaims) {
    const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
    return `${payload}.${tokenMac(payload)}`;
  }

  function verifyUploadToken(token: string): UploadClaims | null {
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

  return {
    signUploadToken,
    verifyUploadToken,

    createUpload(input: { fileName: string }): SafetyUploadDto {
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
          throw new PrivateAttachmentError(
            400,
            "An attachment upload has expired. Please remove it and upload it again.",
          );
        }
        return claim;
      });

      const publicIds = claims.map((claim) => claim.publicId);
      if (new Set(publicIds).size !== publicIds.length) {
        throw new PrivateAttachmentError(400, "The same attachment was added twice.");
      }
      if ((await scope.store.countAttached(publicIds)) > 0) {
        throw new PrivateAttachmentError(409, "An attachment has already been submitted.");
      }

      const attachments: ClaimedAttachment[] = [];
      for (const claim of claims) {
        const asset = await storageAdapter.findResource(
          claim.publicId,
          claim.resourceType,
          DELIVERY_TYPE,
        );
        if (!asset) {
          throw new PrivateAttachmentError(
            400,
            "An attachment did not finish uploading. Please upload it again.",
          );
        }

        if (asset.bytes <= 0 || asset.bytes > SAFETY_ATTACHMENT_MAX_BYTES) {
          await storageAdapter.destroy(claim.publicId, claim.resourceType, DELIVERY_TYPE);
          throw new PrivateAttachmentError(413, "Each file must be 5MB or smaller.");
        }

        // For images, Cloudinary's stored format must match too: a download
        // asking for another format would be transcoded and pass the byte
        // check. Bytes are read through the API download (signed delivery URLs
        // are refused for PDFs: Cloudinary blocks PDF delivery by default).
        const storedFormatMatches =
          claim.resourceType === "raw" || asset.format === claim.format;
        const head = storedFormatMatches
          ? await storageAdapter.readHead(
              storageAdapter.privateDownloadUrl({
                publicId: claim.publicId,
                resourceType: claim.resourceType,
                format: claim.format,
                deliveryType: DELIVERY_TYPE,
                expiresAt: new Date(Date.now() + 60_000),
              }),
              16,
            )
          : null;
        if (!head || sniffAttachmentFormat(head) !== claim.format) {
          await storageAdapter.destroy(claim.publicId, claim.resourceType, DELIVERY_TYPE);
          throw new PrivateAttachmentError(415, "Only PDF, JPG, JPEG and PNG files are allowed.");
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

    downloadLink: privateDownloadLink,

    /** Deletes uploads older than the cutoff that no record references. */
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
          const keep = await scope.store.attachedIds(stale.map((resource) => resource.publicId));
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
}
