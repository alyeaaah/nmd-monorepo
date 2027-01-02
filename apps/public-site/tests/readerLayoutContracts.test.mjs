import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
const file = (path) => readFile(new URL(path, import.meta.url), "utf8");
test("rubric discovery requests bounded list results, not per-article details", async () => {
  const source = await file("../src/lib/readerRubrics.ts");
  assert.match(source, /RUBRIC_HOME_LIMIT = 9/);
  assert.match(source, /RUBRIC_PAGE_SIZE = 2/);
  assert.match(source, /i \+= 3/);
  assert.match(source, /mediaFormat:\s*"gallery"/);
  assert.match(source, /item\.hasGallery\s*===\s*true/);
  assert.doesNotMatch(source, /getPublicNewsArticle/);
});
test("reader share notch is a reusable transparent mask and share control remains outside artwork", async () => {
  const source = await file("../src/components/ReaderThumbnail.tsx");
  const mask = await file("../public/brand/reader-notch.svg");
  assert.match(mask, /viewBox="0 0 68 68"/);
  assert.match(mask, /Q68 12 56 12 H30 Q12 12 12 30 V56 Q12 68 0 68/);
  assert.match(source, /hasImage \? "bg-transparent" : "bg-reader-surface"/);
  assert.match(source, /mask-composite:exclude/);
  assert.match(source, /mask-size:100%_100%,68px_68px/);
  assert.match(source, /mask-size:100%_100%,59px_59px/);
  assert.match(source, /<\/div>\s*\{!hasImage\s*&&[\s\S]*?<\/div>\s*\)\}\s*\{url\s*&&\s*\(?\s*<div[^>]*>\s*<ShareArticleButton/);
});
test("public footer contains entry to sign in and active rubrics, not the anonymous masthead", async () => {
  const footer = await file("../src/components/landing/SiteFooter.tsx");
  const navbar = await file("../src/components/SiteNavbar.tsx");
  assert.match(footer, /\["Masuk",\s*"\/auth\/login"\]/);
  assert.match(footer, /useReaderRubrics/);
  assert.match(navbar, /useReaderRubrics/);
  assert.doesNotMatch(navbar, />\s*Masuk\s*</);
});

test("compact share popover aligns toward available viewport space", async () => {
  const thumbnail=await file("../src/components/ReaderThumbnail.tsx");
  const share=await file("../src/app/news/[slug]/ShareArticleButton.tsx");
  assert.match(thumbnail,/align=\{compact \? "left" : "right"\}/);
  assert.match(share,/max-sm:left-0 max-sm:right-auto/);
});
