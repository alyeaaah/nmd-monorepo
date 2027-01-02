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
  assert.match(mask, /Q68 12 56 12 H34 A22 22 0 0 0 12 34 V56 Q12 68 0 68/);
  const large = await file("../public/brand/reader-notch-large.svg");
  const small = await file("../public/brand/reader-notch-small.svg");
  assert.match(large, /viewBox="0 0 68 68"/);
  assert.match(large, /Q68 12 56 12 H36 A24 24 0 0 0 12 36 V56 Q12 68 0 68/);
  assert.match(small, /viewBox="0 0 59 59"/);
  assert.match(small, /Q59 10\.411765 48\.588235 10\.411765 H30\.411765 A20 20 0 0 0 10\.411765 30\.411765 V48\.588235 Q10\.411765 59 0 59/);
  assert.match(source, /compact \? "\[mask-image:linear-gradient\(black,black\),url\(\/brand\/reader-notch-small\.svg\)\]/);
  assert.match(source, /: lead \? "\[mask-image:linear-gradient\(black,black\),url\(\/brand\/reader-notch-large\.svg\)\]/);
  assert.match(source, /max-sm:\[mask-image:linear-gradient\(black,black\),url\(\/brand\/reader-notch-small\.svg\)\]/);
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
