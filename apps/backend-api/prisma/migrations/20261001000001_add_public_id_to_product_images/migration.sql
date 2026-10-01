-- Add public_id column to product_images so each image can persist the
-- Cloudinary public id alongside its secure delivery URL. This enables
-- direct-to-Cloudinary signed uploads and later cleanup/destroy of orphaned
-- assets without proxying bytes through the API.
ALTER TABLE "product_images" ADD COLUMN "public_id" VARCHAR(255);
