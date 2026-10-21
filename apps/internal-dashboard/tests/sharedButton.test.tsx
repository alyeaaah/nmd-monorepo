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
