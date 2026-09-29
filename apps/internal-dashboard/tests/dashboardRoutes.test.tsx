import assert from "node:assert/strict";
import { test } from "node:test";
import type { PermissionCode } from "@repo/shared-schema/v1/permissions";
import {
  dashboardRoutes,
  firstAccessibleDashboardPath,
  visibleDashboardSidebarSections
} from "../src/routes/dashboardRoutes";

const can = (...grants: PermissionCode[]) => (permission: PermissionCode) =>
  grants.includes(permission);

test("all matrix destinations are distinct and dashboard paths are basename-relative", () => {
  assert.equal(dashboardRoutes.length, 17);
  assert.equal(new Set(dashboardRoutes.map((route) => route.path)).size, 17);
  assert.equal(new Set(dashboardRoutes.map((route) => route.title)).size, 17);
  assert.ok(dashboardRoutes.every((route) => !route.path.startsWith("/dashboard")));
  assert.ok(dashboardRoutes.some((route) => route.path === "/hcp-requests" && route.permission === "hcp_requests.view"));
  assert.ok(dashboardRoutes.some((route) => route.path === "/news" && route.permission === "news.view"));
});

test("product-only and category-only menus hide other leaves and empty sections", () => {
  const product = visibleDashboardSidebarSections(can("products.view"));
  assert.equal(product.length, 1);
  assert.equal(product[0].title, "Content Management");
  assert.equal(product[0].nodes.length, 1);
  const productNode = product[0].nodes[0];
  assert.equal(productNode.type, "parent");
  if (productNode.type === "parent") {
    assert.deepEqual(productNode.children.map((child) => child.path), ["/products"]);
  }

  const category = visibleDashboardSidebarSections(can("product_categories.view"));
  const categoryNode = category[0].nodes[0];
  assert.equal(categoryNode.type, "parent");
  if (categoryNode.type === "parent") {
    assert.deepEqual(categoryNode.children.map((child) => child.path), ["/product-categories"]);
  }
});

test("default navigation follows visible sidebar order and no grants return no access", () => {
  assert.equal(firstAccessibleDashboardPath(can("products.view")), "/products");
  assert.equal(firstAccessibleDashboardPath(can("roles.view", "products.view")), "/roles");
  assert.equal(firstAccessibleDashboardPath(can("dashboard.view", "roles.view")), "/overview");
  assert.equal(firstAccessibleDashboardPath(can()), null);
  assert.deepEqual(visibleDashboardSidebarSections(can()), []);
});
