import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// The side menu renders the sidebar from dashboardRoutes.tsx, while the route
// tests check the copy in dashboardRouteRegistry.ts (dashboardRoutes.tsx
// imports SVG icons and cannot load under Node). A menu item added to only
// one copy is invisible or untested, so compare their outlines as source.
function sidebarOutline(file: string) {
  const source = readFileSync(new URL(`../src/routes/${file}`, import.meta.url), "utf8");
  const start = source.indexOf("export const dashboardSidebarSections");
  const end = source.indexOf("\n];", start);
  assert.ok(start >= 0 && end > start, `sidebar sections not found in ${file}`);
  const block = source.slice(start, end);
  return [...block.matchAll(/title: "([^"]+)"|key: "([^"]+)"|path: "([^"]+)"/g)].map(
    (match) => match[1] ?? match[2] ?? match[3],
  );
}

test("rendered sidebar matches the route registry sidebar", () => {
  assert.deepEqual(
    sidebarOutline("dashboardRoutes.tsx"),
    sidebarOutline("dashboardRouteRegistry.ts"),
  );
});
