import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const base = new URL("../public/brand/", import.meta.url);

async function logo(name) {
  return readFile(new URL(name, base), "utf8");
}

test("reader wordmarks use the same transparent NMDC vector in both themes", async () => {
  const [light, night] = await Promise.all([
    logo("nmdc-feed-light.svg"),
    logo("nmdc-feed-night.svg"),
  ]);

  for (const svg of [light, night]) {
    assert.match(svg, /viewBox="-36 0 736 246"/);
    assert.match(svg, /<title id="title">NMDC Feed<\/title>/);
    assert.doesNotMatch(
      svg,
      /<image\b|data:image\//i,
      "wordmark stays vector, not embedded raster",
    );
    assert.equal((svg.match(/<path\b/g) ?? []).length, 6);
    assert.equal((svg.match(/<circle\b/g) ?? []).length, 1);
    assert.match(svg, /fill="#E35436"/, "the .FEED accent remains coral");
  }

  const geometry = (svg) =>
    [...svg.matchAll(/<path\b[^>]*\bd="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(
    geometry(light),
    geometry(night),
    "theme variants use identical vector paths",
  );
  assert.match(light, /<g fill="#141414">/);
  assert.match(night, /<g fill="#F5F5F5">/);
});

test("BrandMark exposes one accessible name and switches the vector variant via the reader theme", async () => {
  const source = await readFile(
    new URL("../src/components/BrandMark.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /role="img"\s+aria-label="NMDC Feed"/);
  assert.match(source, /nmdc-feed-light\.svg[\s\S]*?dark:hidden/);
  assert.match(source, /nmdc-feed-night\.svg[\s\S]*?dark:block/);
  assert.equal((source.match(/aria-hidden="true"/g) ?? []).length, 2);
  assert.equal((source.match(/alt=""/g) ?? []).length, 2);
});

test("the theme initializer runs synchronously in the document head", async () => {
  const layout = await readFile(
    new URL("../src/app/layout.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    layout,
    /<head>[\s\S]*?<script src="\/theme-init\.js" \/>[\s\S]*?<\/head>/,
  );
});

test("the dark footer always uses the inverse logo", async () => {
  const footer = await readFile(
    new URL("../src/components/landing/SiteFooter.tsx", import.meta.url),
    "utf8",
  );
  assert.match(footer, /<BrandMark inverse\s*\/>/);
});

test("home reader colors use semantic night surfaces and preserve the shared CMS card default", async () => {
  const home = await readFile(new URL("../src/app/home-hero.tsx", import.meta.url), "utf8");
  const editorial = await readFile(new URL("../src/components/EditorialNewsCard.tsx", import.meta.url), "utf8");
  const shared = await readFile(new URL("../../../packages/ui/src/components/NewsCard.tsx", import.meta.url), "utf8");
  assert.match(home, /bg-white dark:bg-reader-background/);
  assert.match(home, /dark:bg-reader-surface/);
  assert.match(editorial, /text-reader-text/);
  assert.match(editorial, /ReaderThumbnail/);
  assert.match(shared, /readerTheme = false/);
});
