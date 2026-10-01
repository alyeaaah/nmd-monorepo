import assert from "node:assert/strict";
import crypto from "node:crypto";
import { before, test } from "node:test";
import { v2 as cloudinary } from "cloudinary";

import { mediaSigningService } from "../src/modules/v1/media/media-signing.service";
import { env } from "../src/config/env";

const API_SECRET = "super-secret-api-secret";
const API_KEY = "123456789012345";
const CLOUD_NAME = "test-cloud";

// Point the Cloudinary SDK at deterministic fake credentials. The signing
// service reads api key/secret/cloud name lazily from the SDK config at call
// time, so configuring it here (before any assertion runs) isolates the test
// from the real account in `.env`.
before(() => {
  cloudinary.config({
    cloud_name: CLOUD_NAME,
    api_key: API_KEY,
    api_secret: API_SECRET,
  });
});

function sign(params: Record<string, string | number>): string {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return crypto.createHash("sha1").update(toSign + API_SECRET).digest("hex");
}

test("createSignedUpload issues a verifiable signed credential", () => {
  const signed = mediaSigningService.createSignedUpload({
    filename: "photo.png",
    mimeType: "image/png",
  });

  assert.equal(signed.cloudName, CLOUD_NAME);
  assert.equal(signed.apiKey, API_KEY);
  assert.equal(signed.folder, env.CLOUDINARY_UPLOAD_FOLDER);
  assert.equal(signed.resourceType, "image");
  assert.match(signed.publicId, /^[0-9a-f-]{36}\.png$/);
  assert.ok(signed.timestamp > 0);
  assert.equal(
    signed.uploadUrl,
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
  );

  // The signature must match Cloudinary's SHA-1 sorted-params algorithm.
  const expected = sign({
    timestamp: signed.timestamp,
    public_id: signed.publicId,
    folder: signed.folder,
    resource_type: "image",
    allowed_formats: "png,jpg",
  });
  assert.equal(signed.signature, expected);
});

test("verifyUploadResponse accepts a valid signature and rejects tampering", () => {
  const folder = env.CLOUDINARY_UPLOAD_FOLDER;
  const publicId = `${folder}/some-uuid.png`;
  const version = 1710000000;

  const goodSignature = sign({ public_id: publicId, version });

  const ok = mediaSigningService.verifyUploadResponse({
    publicId,
    version,
    signature: goodSignature,
  });
  assert.ok(ok);
  assert.equal(ok?.publicId, publicId);
  assert.equal(ok?.folder, folder);

  // Tampered signature is rejected.
  const tampered = mediaSigningService.verifyUploadResponse({
    publicId,
    version,
    signature: "deadbeef",
  });
  assert.equal(tampered, null);

  // Public id outside the configured folder is rejected.
  const wrongFolder = mediaSigningService.verifyUploadResponse({
    publicId: "elsewhere/asset.png",
    version,
    signature: sign({
      public_id: "elsewhere/asset.png",
      version,
    }),
  });
  assert.equal(wrongFolder, null);
});
