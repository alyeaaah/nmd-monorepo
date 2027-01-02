import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const navbar = () => readFile(new URL("../src/components/SiteNavbar.tsx", import.meta.url), "utf8");

test("reader header has one accessible three-mode theme control", async () => {
  const source = await navbar();
  assert.equal((source.match(/aria-label="Tema tampilan"/g) || []).length, 1);
  assert.match(source, /role="group"\s+aria-label="Tema tampilan"/);
  for (const label of ["Terang", "Gelap", "Otomatis"]) assert.match(source, new RegExp(`label: "${label}"`));
  assert.match(source, /aria-pressed=\{preference === option\.value\}/);
  assert.match(source, /onClick=\{\(\) => setPreference\(option\.value\)\}/);
  assert.match(source, /!h-11 !min-w-11/);
  assert.match(source, /absolute bottom-2 left-1\/2[^\n]*lg:static/);
  assert.match(source, /max-lg:pb-\[4\.25rem\]/);
  assert.doesNotMatch(source, /aria-label="Gunakan tema perangkat"/);
});

test("header centers categories if they fit, caps the strip at eight, and preserves discovery", async () => {
  const source = await navbar();
  assert.match(source, /rubrics\.slice\(0, 8\)/);
  assert.match(source, /visibleRubrics\.map\(\(rubric\)/);
  assert.match(source, /overflow-x-auto/);
  assert.match(source, /w-max min-w-full justify-center/);
  assert.match(source, /href="\/news"[\s\S]*?Semua rubrik/);
  assert.match(source, /focus-visible:outline-reader-focus/);
});

test("signed-in reader account remains reachable in the narrow header menu", async () => {
  const source = await navbar();
  assert.match(source, /key: "reader-account", href: accountHref/);
  assert.match(source, /item\.key === "reader-account" \|\|/);
  assert.match(source, /max-\[1080px\]:!hidden/);
  assert.match(source, /dashboardUrlForReturnPath\(null, clientEnv\.DASHBOARD_URL\)/);
});
