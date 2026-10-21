import assert from "node:assert/strict";
import { test } from "node:test";
import {
  postInputSchema,
  postListQuerySchema,
  postCommentInputSchema,
} from "@repo/shared-schema";

const id = "13061e87-5fe0-48b8-84e4-3bf8a53d51a7";
const image = {
  type: "IMAGE",
  url: "https://example.com/image.jpg",
  publicId: "uploads/image.jpg",
  fileName: "image.jpg",
  mimeType: "image/jpeg",
  sizeBytes: 1024,
  sortOrder: 0,
};
const input = {
  spaceIds: [id],
  title: "Clinical case",
  caption: "Case discussion",
  attachments: [image],
};
test("post creation requires spaces, title and caption and permits text-only posts", () => {
  assert.equal(postInputSchema.safeParse(input).success, true);
  assert.equal(
    postInputSchema.safeParse({ ...input, attachments: [] }).success,
    true,
  );
  for (const change of [
    { spaceIds: [] },
    { spaceIds: [id, id] },
    { title: "  " },
    { caption: "  " },
  ]) {
    assert.equal(
      postInputSchema.safeParse({ ...input, ...change }).success,
      false,
    );
  }
});
test("post attachments reject unsupported types, unsafe URLs, category mismatches and oversized files", () => {
  for (const change of [
    { mimeType: "image/svg+xml" },
    { url: "javascript:alert(1)" },
    { type: "PDF" },
    { sizeBytes: 5242881 },
    { sizeBytes: 0 },
  ]) {
    assert.equal(
      postInputSchema.safeParse({
        ...input,
        attachments: [{ ...image, ...change }],
      }).success,
      false,
    );
  }
  const pdf = {
    ...image,
    type: "PDF",
    mimeType: "application/pdf",
    fileName: "case.pdf",
  };
  assert.equal(
    postInputSchema.safeParse({ ...input, attachments: [image, pdf] }).success,
    true,
  );
  assert.equal(
    postInputSchema.safeParse({ ...input, attachments: Array(21).fill(image) })
      .success,
    false,
  );
});
test("post filters validate dates, IDs and pagination", () => {
  assert.equal(
    postListQuerySchema.safeParse({
      from: "2026-10-21T00:00:00Z",
      to: "2026-10-20T00:00:00Z",
    }).success,
    false,
  );
  assert.equal(
    postListQuerySchema.safeParse({ spaceId: "invalid" }).success,
    false,
  );
  assert.equal(
    postListQuerySchema.safeParse({ pageSize: 1000 }).success,
    false,
  );
  assert.deepEqual(postListQuerySchema.parse({ q: " clinical ", page: "2" }), {
    q: "clinical",
    page: 2,
    pageSize: 10,
  });
});
test("comments reject blank and overlong content", () => {
  assert.equal(postCommentInputSchema.safeParse({ body: "  " }).success, false);
  assert.equal(
    postCommentInputSchema.safeParse({ body: "x".repeat(3001) }).success,
    false,
  );
  assert.deepEqual(postCommentInputSchema.parse({ body: " helpful " }), {
    body: "helpful",
  });
});
