import crypto from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { env } from "../../../config/env";

const SIGNATURE_TTL_SECONDS = 60 * 10; // 10 minutes

export type SignedUploadParams = {
  signature: string;
  timestamp: number;
  apiKey: string;
  cloudName: string;
  folder: string;
  publicId: string;
  resourceType: "image";
  allowedFormats: ("png" | "jpg")[];
  maxBytes: number;
  uploadUrl: string;
  expiresAt: string;
};

function apiSecret(): string {
  const secret = cloudinary.config("api_secret");
  if (typeof secret !== "string" || !secret) {
    throw new Error("Cloudinary API secret is not configured");
  }
  return secret;
}

function apiKey(): string {
  const key = cloudinary.config("api_key");
  if (typeof key !== "string" || !key) {
    throw new Error("Cloudinary API key is not configured");
  }
  return key;
}

function cloudName(): string {
  const name = cloudinary.config("cloud_name");
  if (typeof name !== "string" || !name) {
    throw new Error("Cloudinary cloud name is not configured");
  }
  return name;
}

/**
 * Cloudinary upload signatures are computed as the SHA-1 hash of the sorted
 * upload parameters (excluding `file` and the signature itself) concatenated
 * with the API secret. This mirrors Cloudinary's own signing algorithm and is
 * safe to compute server-side because the secret never leaves the process.
 */
function signUploadParams(params: Record<string, string | number>): string {
  const api_secret = apiSecret();
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");

  return crypto.createHash("sha1").update(toSign + api_secret).digest("hex");
}

function normalizeMimeType(mimeType: string): "png" | "jpg" {
  return mimeType === "image/png" ? "png" : "jpg";
}

/**
 * Issue a short-lived signed upload credential. The browser POSTs the file
 * directly to Cloudinary using these parameters; `signature` and `timestamp`
 * prove the request was authorized by the server without exposing the API
 * secret.
 */
export const mediaSigningService = {
  createSignedUpload(input: {
    filename: string;
    mimeType: "image/png" | "image/jpeg";
  }): SignedUploadParams {
    const extension = normalizeMimeType(input.mimeType);
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = env.CLOUDINARY_UPLOAD_FOLDER;
    const publicId = `${crypto.randomUUID()}.${extension}`;

    const params = {
      timestamp,
      public_id: publicId,
      folder,
      resource_type: "image",
      allowed_formats: "png,jpg",
    };

    const signature = signUploadParams(params);

    return {
      signature,
      timestamp,
      apiKey: apiKey(),
      cloudName: cloudName(),
      folder,
      publicId,
      resourceType: "image",
      allowedFormats: ["png", "jpg"],
      maxBytes: env.MEDIA_MAX_BYTES,
      uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName()}/image/upload`,
      expiresAt: new Date(
        (timestamp + SIGNATURE_TTL_SECONDS) * 1000,
      ).toISOString(),
    };
  },

  /**
   * Verify the signature returned in a Cloudinary upload response, proving the
   * public id was actually uploaded to our account under the configured
   * folder. Cloudinary signs its upload response over `public_id` + `version`
   * using signature version 1 (the SDK's `verify_api_response_signature`
   * convention).
   */
  verifyUploadResponse(input: {
    publicId: string;
    version: number;
    signature: string;
  }): { publicId: string; folder: string } | null {
    const folder = env.CLOUDINARY_UPLOAD_FOLDER;
    if (!input.publicId.startsWith(`${folder}/`)) {
      return null;
    }

    const expected = (
      cloudinary.utils.api_sign_request as (
        params: Record<string, unknown>,
        secret: string,
        algorithm: null,
        version: number,
      ) => string
    )(
      { public_id: input.publicId, version: input.version },
      apiSecret(),
      null,
      1,
    );

    if (!safeEqual(expected, input.signature)) {
      return null;
    }

    return { publicId: input.publicId, folder };
  },
};

function safeEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}
