import assert from "node:assert/strict";
import { test } from "node:test";
import {
  sanitizeRichText,
  sanitizeStoredRichText,
} from "../src/lib/rich-text";

test("strips executable markup and unsafe URLs", () => {
  const dirty =
    '<p onclick="steal()">Hi<script>alert(1)</script></p>' +
    '<img src="x" onerror="alert(1)"><img src="javascript:alert(1)">' +
    '<a href="javascript:alert(1)">x</a><iframe src="https://evil"></iframe>' +
    '<p style="background:url(x)">s</p><svg onload="alert(1)"></svg>';
  const clean = sanitizeRichText(dirty);
  for (const needle of [
    "script",
    "onerror",
    "onclick",
    "javascript:",
    "iframe",
    "style=",
    "svg",
    "onload",
  ]) {
    assert.ok(!clean.toLowerCase().includes(needle), `${needle} in ${clean}`);
  }
  assert.ok(clean.includes("<p>Hi</p>"));
});

test("keeps editor formatting, safe links and https images", () => {
  const html =
    '<h2 class="text-heading-2">T</h2><p class="ql-align-center">a <strong>b</strong></p>' +
    '<a href="https://nmdc.example/x">l</a><img src="https://res.cloudinary.com/a.png" alt="a">';
  const clean = sanitizeRichText(html);
  assert.ok(clean.includes('<h2 class="text-heading-2">T</h2>'));
  assert.ok(clean.includes('class="ql-align-center"'));
  assert.ok(
    clean.includes(
      '<a href="https://nmdc.example/x" target="_blank" rel="noopener noreferrer">l</a>',
    ),
  );
  assert.ok(clean.includes('<img src="https://res.cloudinary.com/a.png" alt="a" />'));
});

test("preserves the URL-encoded storage format", () => {
  const encoded = encodeURIComponent('<p>50% off<script>x()</script></p>');
  const stored = sanitizeStoredRichText(encoded);
  assert.equal(decodeURIComponent(stored), "<p>50% off</p>");

  assert.equal(sanitizeStoredRichText("<p>100%</p>"), "<p>100%</p>");
  assert.equal(sanitizeStoredRichText(null), null);
  assert.equal(sanitizeStoredRichText(undefined), undefined);
});

test("article table structure survives sanitization without executable attributes", () => {
  const html = '<table style="width:3000px" onclick="x()"><caption>Results</caption><thead><tr><th scope="col">Name</th></tr></thead><tbody><tr><td colspan="2"><a href="javascript:x()">Unsafe</a></td></tr></tbody></table>';
  const clean = sanitizeRichText(html);
  for (const needle of ["<table>", "<caption>Results</caption>", '<th scope="col">Name</th>', '<td colspan="2">', "<tbody>"]) assert.ok(clean.includes(needle), needle);
  for (const needle of ["style=", "onclick", "javascript:"]) assert.ok(!clean.includes(needle), needle);
});
