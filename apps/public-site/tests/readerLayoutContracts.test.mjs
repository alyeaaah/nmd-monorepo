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
test("reader share notch uses a single transparent clip without raster mask seams", async () => {
  const source = await file("../src/components/ReaderThumbnail.tsx");
  const css = await file("../src/app/globals.css");
  assert.match(source, /compact \? "\[--reader-notch-size:59px\] \[--reader-notch-shoulder:10\.411765px\] \[--reader-notch-radius:20px\]/);
  assert.match(source, /: lead \? "\[--reader-notch-size:68px\] \[--reader-notch-shoulder:12px\] \[--reader-notch-radius:24px\]/);
  assert.match(source, /: "\[--reader-notch-size:68px\] \[--reader-notch-shoulder:12px\] \[--reader-notch-radius:22px\]/);
  assert.match(source, /max-sm:\[--reader-notch-size:59px\] max-sm:\[--reader-notch-shoulder:10\.411765px\] max-sm:\[--reader-notch-radius:20px\]/);
  assert.match(source, /hasImage \? "bg-transparent" : "bg-reader-surface"/);
  assert.doesNotMatch(source, /mask-image|mask-composite|mask-size|mask-position/);
  assert.match(css, /\.reader-notch-clip \{[\s\S]*?clip-path: polygon\(/);
  assert.match(css, /@supports \(clip-path: shape\(from 0 0, line to 100% 100%, close\)\) \{/);
  assert.match(css, /arc to calc\(100% - var\(--reader-notch-edge\)\) calc\(100% - var\(--reader-notch-inner\)\) of var\(--reader-notch-radius\) ccw/);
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
