import assert from "node:assert/strict";
import { test } from "node:test";
import {
  groupPostAttachments,
  validatePostFile,
} from "../src/pages/posts/postHelpers";
import {
  visibleDashboardSidebarSections,
  dashboardRouteItems,
} from "../src/routes/dashboardRouteRegistry";

test("images are grouped above PDFs regardless of upload order, preserving category order", () => {
  const files = [
    { id: "pdf-first", type: "PDF" as const, sortOrder: 0 },
    { id: "image-second", type: "IMAGE" as const, sortOrder: 1 },
    { id: "pdf-third", type: "PDF" as const, sortOrder: 2 },
    { id: "image-fourth", type: "IMAGE" as const, sortOrder: 3 },
  ];
  const { images, pdfs } = groupPostAttachments(files);
  assert.deepEqual(
    [...images, ...pdfs].map((file) => file.id),
    ["image-second", "image-fourth", "pdf-first", "pdf-third"],
  );
  assert.equal(files[0].id, "pdf-first");
});
test("post uploader accepts images and PDFs, enforcing the file size cap", () => {
  for (const type of ["image/jpeg", "image/png", "application/pdf"])
    assert.equal(validatePostFile({ type, size: 5242880 }), null);
  assert.ok(validatePostFile({ type: "image/jpeg", size: 5242881 }));
  assert.ok(validatePostFile({ type: "application/msword", size: 100 }));
  assert.ok(validatePostFile({ type: "application/pdf", size: 0 }));
});
test("Post Management is an admin submenu below Space Management", () => {
  assert.equal(
    dashboardRouteItems.find((route) => route.path === "/posts")?.permission,
    "post_management.view",
  );
  const sections = visibleDashboardSidebarSections((permission) =>
    [
      "post_management.view",
      "post_management.create",
      "space_management.view",
      "space_management.create",
    ].includes(permission),
  );
  const spaces = sections
    .flatMap((section) => section.nodes)
    .find((node) => node.type === "parent" && node.key === "spaces-management");
  assert.ok(spaces && spaces.type === "parent");
  assert.deepEqual(
    spaces.children.map((child) => child.path),
    ["/spaces", "/posts"],
  );
  const hcpSections = visibleDashboardSidebarSections((permission) =>
    ["spaces.view", "spaces.update"].includes(permission),
  );
  assert.equal(JSON.stringify(hcpSections).includes('"/posts"'), false);
});
