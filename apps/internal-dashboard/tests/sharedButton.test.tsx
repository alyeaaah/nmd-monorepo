import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Button } from "../../../packages/ui/src/components/Button";

test("shared loading buttons prevent duplicate submits and expose busy state", () => {
  const html = renderToStaticMarkup(
    <Button loading disabled={false}>
      Publish
    </Button>,
  );
  assert.match(html, /disabled=""/);
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /Publish/);
});

test("shared buttons default to a non-submitting button and preserve explicit disabled state", () => {
  const html = renderToStaticMarkup(
    <Button
      disabled
      loading={false}
      aria-label="Delete post"
      icon={<span>Delete icon</span>}
    />,
  );
  assert.match(html, /type="button"/);
  assert.match(html, /disabled=""/);
  assert.match(html, /aria-label="Delete post"/);
  assert.match(html, /Delete icon/);
});

test("shared submit buttons retain native form targeting and omit component-only props", () => {
  const html = renderToStaticMarkup(
    <Button
      type="submit"
      form="profile"
      name="intent"
      value="save"
      shape="round"
      size="lg"
    >
      Save
    </Button>,
  );
  assert.match(html, /type="submit"/);
  assert.match(html, /form="profile"/);
  assert.match(html, /name="intent"/);
  assert.match(html, /value="save"/);
  assert.doesNotMatch(html, /\s(?:shape|variant|size)=/);
});

test("shared text icon buttons keep accessible labels and focus attributes", () => {
  const html = renderToStaticMarkup(
    <Button
      variant="text"
      shape="circle"
      size="sm"
      aria-label="Insert image"
      tabIndex={0}
      icon={<span>Image</span>}
    />,
  );
  assert.match(html, /type="button"/);
  assert.match(html, /aria-label="Insert image"/);
  assert.match(html, /tabindex="0"/);
  assert.match(html, /Image/);
  assert.doesNotMatch(html, /\s(?:shape|variant|size)=/);
});
