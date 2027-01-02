import assert from "node:assert/strict";
import { test } from "node:test";
import { splitSanitizedArticleForAd } from "../src/lib/articleAdBoundary.ts";

test("structured ad boundary preserves nested tags and complete normalized article blocks", () => {
  const input =
    '<p>Opening <strong>safe lede</strong> &amp; <a href="https://example.test/">link</a>.</p><h2>Heading</h2><p>Rest <em>intact</em>.</p><div class="news-table-scroll"><table><tr><td>Cell</td></tr></table></div>';
  const split = splitSanitizedArticleForAd(input);
  assert.ok(split);
  assert.equal(
    split.lede,
    '<p>Opening <strong>safe lede</strong> &amp; <a href="https://example.test/">link</a>.</p>',
  );
  assert.match(
    split.remainder,
    /^<h2>Heading<\/h2><p>Rest <em>intact<\/em>\.<\/p>/,
  );
  assert.match(split.remainder, /<table><tr><td>Cell<\/td><\/tr><\/table>/);
});
test("no guessed placement in short articles, nested headings or ambiguous lead", () => {
  for (const html of [
    "",
    "<p>Short story.</p>",
    "<h2>Heading</h2><p>Paragraph</p>",
    '<p><img src="/image.png"></p><h2>Heading</h2>',
    "<blockquote><p>Quote.</p></blockquote><h2>Heading</h2>",
    "<p>Lead.</p><div><h2>Nested heading</h2></div>",
  ])
    assert.equal(splitSanitizedArticleForAd(html), null, html);
});
