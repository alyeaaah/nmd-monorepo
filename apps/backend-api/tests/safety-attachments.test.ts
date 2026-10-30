import assert from "node:assert/strict";
import { mock, test } from "node:test";
import {
  SAFETY_ATTACHMENT_MAX_BYTES,
  createSafetyReportRequestSchema,
  createSafetyUploadRequestSchema,
} from "@repo/shared-schema";
import { env } from "../src/config/env";
import { storageAdapter } from "../src/modules/v1/media/storage-adapter";
import {
  SafetyAttachmentError,
  attachmentStore,
  safeAttachmentName,
  safetyAttachmentService,
  signUploadToken,
  sniffAttachmentFormat,
  verifyUploadToken,
} from "../src/modules/v1/public/safety-attachments.service";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
const PDF = Buffer.from("%PDF-1.7\n");
const HTML = Buffer.from("<html><script>");

async function expectStatus(run: () => Promise<unknown> | unknown, status: number) {
  await assert.rejects(
    async () => run(),
    (error: unknown) => error instanceof SafetyAttachmentError && error.status === status,
  );
}

function stubStorage(asset: { bytes: number; format: string; head: Buffer } | null) {
  mock.method(attachmentStore, "countAttached", async () => 0);
  const destroy = mock.method(storageAdapter, "destroy", async () => undefined);
  mock.method(storageAdapter, "findResource", async (publicId: string) =>
    asset ? { publicId, secureUrl: "", format: asset.format, bytes: asset.bytes } : null,
  );
  mock.method(storageAdapter, "readHead", async () => asset?.head ?? Buffer.alloc(0));
  return destroy;
}

const upload = (fileName: string) =>
  safetyAttachmentService.createUpload({ fileName, byteSize: 100, captchaToken: "t" });

test("upload request schema limits name, type and size", () => {
  const ok = { fileName: "photo.JPEG", byteSize: 100, captchaToken: "t" };
  assert.equal(createSafetyUploadRequestSchema.safeParse(ok).success, true);
  for (const fileName of ["evil.svg", "page.html", "doc.docx", "noext", "x.pdf.exe"]) {
    assert.equal(
      createSafetyUploadRequestSchema.safeParse({ ...ok, fileName }).success,
      false,
      fileName,
    );
  }
  assert.equal(
    createSafetyUploadRequestSchema.safeParse({ ...ok, fileName: `${"a".repeat(252)}.pdf` }).success,
    false,
  );
  assert.equal(
    createSafetyUploadRequestSchema.safeParse({ ...ok, byteSize: SAFETY_ATTACHMENT_MAX_BYTES + 1 }).success,
    false,
  );
  assert.equal(createSafetyUploadRequestSchema.safeParse({ ...ok, byteSize: 0 }).success, false);
});

test("report schema allows at most 3 attachments and limits text fields", () => {
  const base = {
    type: "side-effect",
    fullName: "A",
    email: "a@b.co",
    productName: "P",
    description: "D",
    consent: true,
    captchaToken: "t",
  };
  assert.deepEqual(createSafetyReportRequestSchema.parse(base).attachmentTokens, []);
  assert.equal(
    createSafetyReportRequestSchema.safeParse({ ...base, attachmentTokens: ["a", "b", "c", "d"] }).success,
    false,
  );
  assert.equal(createSafetyReportRequestSchema.safeParse({ ...base, fullName: "a".repeat(161) }).success, false);
  assert.equal(createSafetyReportRequestSchema.safeParse({ ...base, phone: "+234 (0) 801-234" }).success, true);
  assert.equal(createSafetyReportRequestSchema.safeParse({ ...base, phone: "<script>" }).success, false);
});

test("upload slot is private, randomly named and signed", () => {
  const image = upload("../../etc/My Photo.png");
  assert.match(image.uploadUrl, /\/image\/upload$/);
  assert.equal(image.fields.type, "authenticated");
  assert.equal(image.fields.overwrite, "false");
  assert.equal(image.fields.allowed_formats, "png,jpg");
  assert.match(
    image.fields.public_id ?? "",
    new RegExp(`^${env.CLOUDINARY_UPLOAD_FOLDER}/safety-reports/[0-9a-f-]{36}$`),
  );
  assert.equal(verifyUploadToken(image.uploadToken)?.fileName, "My Photo.png");

  const pdf = upload("report.PDF");
  assert.match(pdf.uploadUrl, /\/raw\/upload$/);
  assert.ok(pdf.fields.public_id?.endsWith(".pdf"));
});

test("upload tokens reject tampering and expiry", () => {
  const { uploadToken } = upload("a.png");
  assert.ok(verifyUploadToken(uploadToken));

  const [payload, mac] = uploadToken.split(".");
  const claims = JSON.parse(Buffer.from(payload!, "base64url").toString());
  const forged = Buffer.from(JSON.stringify({ ...claims, publicId: "other/asset" })).toString("base64url");
  assert.equal(verifyUploadToken(`${forged}.${mac}`), null);
  assert.equal(verifyUploadToken(`${payload}.${mac}.extra`), null);
  assert.equal(verifyUploadToken("garbage"), null);

  const expired = signUploadToken({ ...claims, expiresAt: Date.now() - 1 });
  assert.equal(verifyUploadToken(expired), null);
  // A validly signed token must still point inside the safety folder.
  const outside = signUploadToken({ ...claims, publicId: "GUE/other/asset" });
  assert.equal(verifyUploadToken(outside), null);
});

test("file type comes from the bytes", () => {
  assert.equal(sniffAttachmentFormat(PDF), "pdf");
  assert.equal(sniffAttachmentFormat(PNG), "png");
  assert.equal(sniffAttachmentFormat(JPEG), "jpg");
  assert.equal(sniffAttachmentFormat(HTML), null);
});

test("display names are cleaned and keep the real extension", () => {
  assert.equal(safeAttachmentName("C:\\fakepath\\scan <1>.pdf", "pdf"), "scan 1.pdf");
  assert.equal(safeAttachmentName("...", "png"), "attachment.png");
  assert.equal(safeAttachmentName("photo.jpeg", "jpg"), "photo.jpg");
});

test("claiming uploads re-checks what storage holds", async (t) => {
  t.afterEach(() => mock.restoreAll());

  await t.test("accepts a genuine PNG", async () => {
    stubStorage({ bytes: 1000, format: "png", head: PNG });
    const [attachment] = await safetyAttachmentService.claim([upload("a.png").uploadToken]);
    assert.equal(attachment?.format, "png");
    assert.equal(attachment?.bytes, 1000);
  });

  await t.test("deletes a file whose bytes are not the claimed type", async () => {
    const destroy = stubStorage({ bytes: 1000, format: "", head: HTML });
    await expectStatus(() => safetyAttachmentService.claim([upload("a.pdf").uploadToken]), 415);
    assert.equal(destroy.mock.callCount(), 1);
  });

  await t.test("deletes an image stored in another format", async () => {
    const destroy = stubStorage({ bytes: 1000, format: "png", head: JPEG });
    await expectStatus(() => safetyAttachmentService.claim([upload("a.jpg").uploadToken]), 415);
    assert.equal(destroy.mock.callCount(), 1);
  });

  await t.test("deletes an oversized file", async () => {
    const destroy = stubStorage({ bytes: SAFETY_ATTACHMENT_MAX_BYTES + 1, format: "png", head: PNG });
    await expectStatus(() => safetyAttachmentService.claim([upload("a.png").uploadToken]), 413);
    assert.equal(destroy.mock.callCount(), 1);
  });

  await t.test("rejects a file that never reached storage", async () => {
    stubStorage(null);
    await expectStatus(() => safetyAttachmentService.claim([upload("a.png").uploadToken]), 400);
  });

  await t.test("rejects the same upload twice and reused uploads", async () => {
    stubStorage({ bytes: 1000, format: "png", head: PNG });
    const { uploadToken } = upload("a.png");
    await expectStatus(() => safetyAttachmentService.claim([uploadToken, uploadToken]), 400);

    mock.restoreAll();
    stubStorage({ bytes: 1000, format: "png", head: PNG });
    mock.method(attachmentStore, "countAttached", async () => 1);
    await expectStatus(() => safetyAttachmentService.claim([uploadToken]), 409);
  });

  await t.test("rejects an invalid token", async () => {
    stubStorage({ bytes: 1000, format: "png", head: PNG });
    await expectStatus(() => safetyAttachmentService.claim(["not-a-token"]), 400);
  });
});
