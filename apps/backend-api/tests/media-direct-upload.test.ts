import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { env } from "../src/config/env";
import { MediaServiceError, mediaService } from "../src/modules/v1/media/media.service";
import { storageAdapter } from "../src/modules/v1/media/storage-adapter";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PDF = Buffer.from("%PDF-1.7\n");

async function expectStatus(promise: Promise<unknown> | (() => unknown), status: number) {
  await assert.rejects(
    async () => (typeof promise === "function" ? promise() : promise),
    (error: unknown) => error instanceof MediaServiceError && error.status === status,
  );
}

function stubStoredAsset(bytes: number, head: Buffer) {
  const destroy = mock.method(storageAdapter, "destroy", async () => undefined);
  mock.method(storageAdapter, "findResource", async (publicId: string) => ({
    publicId,
    secureUrl: `https://res.cloudinary.com/c/${publicId}`,
    format: "",
    bytes,
  }));
  mock.method(storageAdapter, "readHead", async () => head);
  return destroy;
}

test("direct upload signs a fixed public id and re-validates the stored bytes", async (t) => {
  t.afterEach(() => mock.restoreAll());

  await t.test("signature covers public id, overwrite and formats", () => {
    const upload = mediaService.createDirectUpload({
      kind: "product-image",
      fileName: "Hero Shot.PNG",
      byteSize: 1000,
    });
    assert.match(upload.uploadUrl, /\/image\/upload$/);
    assert.ok(upload.publicId.startsWith(`${env.CLOUDINARY_UPLOAD_FOLDER}/`));
    assert.equal(upload.fields.public_id, upload.publicId);
    assert.equal(upload.fields.overwrite, "false");
    assert.equal(upload.fields.allowed_formats, "png,jpg");
    assert.ok(upload.fields.signature);
  });

  await t.test("rejects oversize and disallowed types before signing", async () => {
    await expectStatus(
      () => mediaService.createDirectUpload({ kind: "product-image", fileName: "a.png", byteSize: env.MEDIA_MAX_BYTES + 1 }),
      413,
    );
    await expectStatus(
      () => mediaService.createDirectUpload({ kind: "product-image", fileName: "a.pdf", byteSize: 10 }),
      415,
    );
    const doc = mediaService.createDirectUpload({ kind: "medical-attachment", fileName: "lab.pdf", byteSize: 10 });
    assert.match(doc.uploadUrl, /\/raw\/upload$/);
  });

  await t.test("finalize accepts a genuine PNG", async () => {
    const upload = mediaService.createDirectUpload({ kind: "product-image", fileName: "a.png", byteSize: 8 });
    const destroy = stubStoredAsset(2048, PNG);
    const asset = await mediaService.finalizeDirectUpload({
      kind: "product-image",
      publicId: upload.publicId,
      uploadToken: upload.uploadToken,
    });
    assert.equal(asset.format, "png");
    assert.equal(destroy.mock.callCount(), 0);
  });

  await t.test("finalize deletes spoofed content and oversize assets", async () => {
    const upload = mediaService.createDirectUpload({ kind: "product-image", fileName: "a.png", byteSize: 8 });
    let destroy = stubStoredAsset(2048, PDF);
    await expectStatus(
      mediaService.finalizeDirectUpload({ kind: "product-image", publicId: upload.publicId, uploadToken: upload.uploadToken }),
      415,
    );
    assert.equal(destroy.mock.callCount(), 1);
    mock.restoreAll();

    destroy = stubStoredAsset(env.MEDIA_MAX_BYTES + 1, PNG);
    await expectStatus(
      mediaService.finalizeDirectUpload({ kind: "product-image", publicId: upload.publicId, uploadToken: upload.uploadToken }),
      413,
    );
    assert.equal(destroy.mock.callCount(), 1);
  });

  await t.test("finalize rejects tampered tokens and swapped ids or kinds", async () => {
    const upload = mediaService.createDirectUpload({ kind: "product-image", fileName: "a.png", byteSize: 8 });
    stubStoredAsset(2048, PNG);
    const [payload] = upload.uploadToken.split(".");
    for (const attempt of [
      { kind: "product-image" as const, publicId: "GUE/other", uploadToken: upload.uploadToken },
      { kind: "space-thumbnail" as const, publicId: upload.publicId, uploadToken: upload.uploadToken },
      { kind: "product-image" as const, publicId: upload.publicId, uploadToken: `${payload}.forged` },
    ]) {
      await expectStatus(mediaService.finalizeDirectUpload(attempt), 400);
    }
  });
});

test("dosage form icons must be at most 128x128", async (t) => {
  t.afterEach(() => mock.restoreAll());

  const finalizeWith = async (width: number | undefined, height: number | undefined) => {
    const destroy = mock.method(storageAdapter, "destroy", async () => undefined);
    mock.method(storageAdapter, "findResource", async (publicId: string) => ({
      publicId,
      secureUrl: `https://res.cloudinary.com/c/${publicId}`,
      format: "png",
      bytes: 8,
      width,
      height,
    }));
    mock.method(storageAdapter, "readHead", async () => PNG);
    const upload = mediaService.createDirectUpload({
      kind: "dosage-form-icon",
      fileName: "tablet.png",
      byteSize: 8,
    });
    const result = mediaService.finalizeDirectUpload({
      kind: "dosage-form-icon",
      publicId: upload.publicId,
      uploadToken: upload.uploadToken,
    });
    return { destroy, result };
  };

  await t.test("accepts 128x128 and smaller", async () => {
    const { destroy, result } = await finalizeWith(128, 64);
    assert.equal((await result).format, "png");
    assert.equal(destroy.mock.callCount(), 0);
  });

  await t.test("rejects and deletes a larger or unmeasured icon", async () => {
    for (const [width, height] of [[129, 64], [64, 512], [undefined, undefined]] as const) {
      const { destroy, result } = await finalizeWith(width, height);
      await expectStatus(result, 400);
      assert.equal(destroy.mock.callCount(), 1);
      mock.restoreAll();
    }
  });

  await t.test("product images keep no dimension limit", async () => {
    mock.method(storageAdapter, "destroy", async () => undefined);
    mock.method(storageAdapter, "findResource", async (publicId: string) => ({
      publicId,
      secureUrl: `https://res.cloudinary.com/c/${publicId}`,
      format: "png",
      bytes: 8,
      width: 4000,
      height: 3000,
    }));
    mock.method(storageAdapter, "readHead", async () => PNG);
    const upload = mediaService.createDirectUpload({ kind: "product-image", fileName: "a.png", byteSize: 8 });
    const asset = await mediaService.finalizeDirectUpload({
      kind: "product-image",
      publicId: upload.publicId,
      uploadToken: upload.uploadToken,
    });
    assert.equal(asset.format, "png");
  });
});
