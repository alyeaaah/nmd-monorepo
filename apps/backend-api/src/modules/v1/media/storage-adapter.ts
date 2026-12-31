import { v2 as cloudinary } from "cloudinary";
import { env } from "../../../config/env";

cloudinary.config({ url: env.CLOUDINARY_URL });

export type UploadResult = {
  assetId?: string;
  productImageReceipt?: string;
  publicId: string;
  secureUrl: string;
  format: string;
  bytes: number;
  /** Persisted first verification time for editorial direct uploads. */
  createdAt?: Date;
  /** Pixel dimensions, when the storage reports them (images). */
  width?: number;
  height?: number;
};

export type StorageResourceType = "image" | "raw";
/** "upload" is publicly deliverable; "authenticated" needs a signed URL. */
export type StorageDeliveryType = "upload" | "authenticated";

export type UploadInput = {
  buffer: Buffer;
  publicId: string;
  resourceType?: StorageResourceType;
};

/**
 * Cloudinary-backed storage. All product images are uploaded under the
 * configured folder (default `NMDC/FEED/UPLOADS`) so they are grouped in the
 * account. The `publicId` returned by Cloudinary is the opaque reference the
 * API exposes; the secure delivery URL is used directly as the product image
 * URL.
 */
export const storageAdapter = {
  async upload(input: UploadInput): Promise<UploadResult> {
    const resourceType = input.resourceType ?? "image";
    const result = await new Promise<UploadResult>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          {
            folder: env.CLOUDINARY_UPLOAD_FOLDER,
            public_id: input.publicId,
            resource_type: resourceType,
          },
          (error, upload) => {
            if (error) return reject(error);
            if (!upload) return reject(new Error("Cloudinary upload failed"));
            resolve({
              publicId: upload.public_id,
              secureUrl: upload.secure_url,
              format: upload.format,
              bytes: upload.bytes,
            });
          },
        )
        .end(input.buffer);
    });

    return result;
  },

  async destroy(
    publicId: string,
    resourceType: StorageResourceType = "image",
    deliveryType: StorageDeliveryType = "upload",
  ): Promise<void> {
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      type: deliveryType,
      invalidate: true,
    });
    if (result.result !== "ok" && result.result !== "not found") throw new Error("Storage did not confirm deletion");
  },

  /**
   * Signed parameters for a browser-to-Cloudinary upload. Only the parameters
   * signed here are accepted by Cloudinary, so the client cannot change the
   * public id, overwrite an existing asset or pick another resource type.
   */
  signDirectUpload(input: {
    publicId: string;
    resourceType: StorageResourceType;
    allowedFormats?: string[];
    deliveryType?: StorageDeliveryType;
  }) {
    const config = cloudinary.config();
    if (!config.cloud_name || !config.api_key || !config.api_secret) {
      throw new Error("Cloudinary is not configured");
    }
    const params: Record<string, string | number> = {
      public_id: input.publicId,
      overwrite: "false",
      timestamp: Math.floor(Date.now() / 1000),
      ...(input.allowedFormats ? { allowed_formats: input.allowedFormats.join(",") } : {}),
      ...(input.deliveryType && input.deliveryType !== "upload"
        ? { type: input.deliveryType }
        : {}),
    };
    const signature = cloudinary.utils.api_sign_request(params, config.api_secret);
    const fields: Record<string, string> = {
      api_key: config.api_key,
      signature,
    };
    for (const [key, value] of Object.entries(params)) fields[key] = String(value);
    return {
      uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloud_name}/${input.resourceType}/upload`,
      fields,
    };
  },

  /** Authoritative metadata for a stored asset, or null when it does not exist. */
  async findResource(
    publicId: string,
    resourceType: StorageResourceType,
    deliveryType: StorageDeliveryType = "upload",
  ): Promise<UploadResult | null> {
    try {
      const resource = await cloudinary.api.resource(publicId, {
        resource_type: resourceType,
        type: deliveryType,
      });
      return {
        publicId: resource.public_id,
        secureUrl: resource.secure_url,
        format: resource.format ?? "",
        bytes: resource.bytes,
        width: typeof resource.width === "number" ? resource.width : undefined,
        height: typeof resource.height === "number" ? resource.height : undefined,
      };
    } catch (error) {
      const status = (error as { error?: { http_code?: number } })?.error?.http_code;
      if (status === 404) return null;
      throw error;
    }
  },

  /** First `length` bytes of a delivered asset, for magic-byte validation. */
  async readHead(url: string, length: number): Promise<Buffer> {
    const response = await fetch(url, {
      headers: { Range: `bytes=0-${length - 1}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Asset fetch failed with ${response.status}`);
    return Buffer.from(await response.arrayBuffer()).subarray(0, length);
  },

  /** Expiring download link for a non-public asset, served as an attachment. */
  privateDownloadUrl(input: {
    publicId: string;
    resourceType: StorageResourceType;
    format: string;
    deliveryType: StorageDeliveryType;
    expiresAt: Date;
  }) {
    return cloudinary.utils.private_download_url(
      input.publicId,
      input.resourceType === "raw" ? "" : input.format,
      {
        resource_type: input.resourceType,
        type: input.deliveryType,
        expires_at: Math.floor(input.expiresAt.getTime() / 1000),
        attachment: true,
      },
    );
  },

  /** One page of assets under `prefix`, for housekeeping jobs. */
  async listResources(input: {
    prefix: string;
    resourceType: StorageResourceType;
    deliveryType: StorageDeliveryType;
    nextCursor?: string;
  }): Promise<{ resources: { publicId: string; createdAt: Date }[]; nextCursor?: string }> {
    const page = await cloudinary.api.resources({
      type: input.deliveryType,
      prefix: input.prefix,
      resource_type: input.resourceType,
      max_results: 500,
      ...(input.nextCursor ? { next_cursor: input.nextCursor } : {}),
    });
    return {
      resources: (page.resources as { public_id: string; created_at: string }[]).map(
        (resource) => ({
          publicId: resource.public_id,
          createdAt: new Date(resource.created_at),
        }),
      ),
      nextCursor: page.next_cursor ?? undefined,
    };
  },
};
