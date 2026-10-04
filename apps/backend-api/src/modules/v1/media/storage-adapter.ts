import { v2 as cloudinary } from "cloudinary";
import { env } from "../../../config/env";

cloudinary.config({ url: env.CLOUDINARY_URL });

export type UploadResult = {
  publicId: string;
  secureUrl: string;
  format: string;
  bytes: number;
};

export type StorageResourceType = "image" | "raw";

export type UploadInput = {
  buffer: Buffer;
  publicId: string;
  resourceType?: StorageResourceType;
};

/**
 * Cloudinary-backed storage. All product images are uploaded under the
 * configured folder (default `GUE/DEXA/UPLOADS`) so they are grouped in the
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
  ): Promise<void> {
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
  },
};
