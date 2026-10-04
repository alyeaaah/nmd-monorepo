import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ACCEPTED_IMAGE_TYPES,
  ACCEPTED_MEDICAL_ATTACHMENT_TYPES,
  MAX_IMAGE_BYTES,
  validateImageFile,
  validateMedicalAttachmentFile,
} from "../src/hooks/media/validation";

function fakeFile(overrides: Partial<File>): File {
  return {
    name: "image.png",
    type: "image/png",
    size: 100,
    lastModified: 0,
    slice: () => new Blob(),
    stream: () => new ReadableStream(),
    text: async () => "",
    arrayBuffer: async () => new ArrayBuffer(0),
    bytes: async () => new Uint8Array(0),
    ...overrides,
  } as unknown as File;
}

test("validateImageFile accepts a small PNG", () => {
  assert.equal(
    validateImageFile(fakeFile({ type: "image/png", size: 100 })),
    null,
  );
});

test("validateImageFile accepts a small JPEG", () => {
  assert.equal(
    validateImageFile(fakeFile({ type: "image/jpeg", size: 100 })),
    null,
  );
});

test("validateImageFile rejects unsupported types", () => {
  const result = validateImageFile(fakeFile({ type: "image/gif", size: 100 }));
  assert.equal(result?.kind, "invalid-type");
});

test("validateImageFile rejects files over 5MB", () => {
  const result = validateImageFile(
    fakeFile({ type: "image/png", size: MAX_IMAGE_BYTES + 1 }),
  );
  assert.equal(result?.kind, "too-large");
});

test("validateImageFile accepts a file exactly at 5MB", () => {
  assert.equal(
    validateImageFile(fakeFile({ type: "image/png", size: MAX_IMAGE_BYTES })),
    null,
  );
});

test("ACCEPTED_IMAGE_TYPES is PNG and JPEG only", () => {
  assert.deepEqual([...ACCEPTED_IMAGE_TYPES], ["image/png", "image/jpeg"]);
});

test("validateMedicalAttachmentFile accepts supported document and text files", () => {
  const acceptedTypes = [
    "application/pdf",
    "text/plain",
    "text/csv",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ];

  for (const type of acceptedTypes) {
    assert.equal(validateMedicalAttachmentFile(fakeFile({ type })), null);
  }
});

test("validateMedicalAttachmentFile keeps image attachment support", () => {
  assert.equal(
    validateMedicalAttachmentFile(fakeFile({ type: "image/png" })),
    null,
  );
  assert.equal(
    validateMedicalAttachmentFile(fakeFile({ type: "image/jpeg" })),
    null,
  );
});

test("validateMedicalAttachmentFile rejects unsupported files and oversized attachments", () => {
  assert.equal(
    validateMedicalAttachmentFile(fakeFile({ type: "application/zip" }))?.kind,
    "invalid-type",
  );
  assert.equal(
    validateMedicalAttachmentFile(
      fakeFile({ type: "application/pdf", size: MAX_IMAGE_BYTES + 1 }),
    )?.kind,
    "too-large",
  );
});

test("ACCEPTED_MEDICAL_ATTACHMENT_TYPES includes images, documents, and text", () => {
  assert.deepEqual([...ACCEPTED_MEDICAL_ATTACHMENT_TYPES], [
    "image/png",
    "image/jpeg",
    "application/pdf",
    "text/plain",
    "text/csv",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ]);
});
