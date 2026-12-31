import assert from "node:assert/strict";
import { test } from "node:test";
import { newsPreviewIdParamSchema, newsPreviewVersionParamSchema } from "@repo/shared-schema";
import { safePreviewImageUrl } from "../src/components/content/richContentHtml";

test("private preview path accepts only canonical positive bounded story and revision IDs", () => {
  for(const input of ["1","9223372036854775807"]) assert.ok(newsPreviewIdParamSchema.safeParse(input).success);
  for(const input of ["0","01","-2","9223372036854775808","abc","1.3"]) assert.ok(!newsPreviewIdParamSchema.safeParse(input).success);
  for(const input of ["1","2147483647"]) assert.ok(newsPreviewVersionParamSchema.safeParse(input).success);
  for(const input of ["0","01","-1","2147483648","1e2","1.5"]) assert.ok(!newsPreviewVersionParamSchema.safeParse(input).success);
});

test("private preview rejects unsafe image URLs, local or relative links and user credentials", () => {
  assert.equal(safePreviewImageUrl("https://example.test/cover.png"),"https://example.test/cover.png");
  for(const value of [null,"", "javascript:alert(1)", "data:image/png;base64,xx","//example.test/a","/api/v1/admin/news/1","http://example.test/cover.png","https://user:pass@example.test/a"]) assert.equal(safePreviewImageUrl(value),null);
});
