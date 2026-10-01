import assert from "node:assert/strict";
import { test } from "node:test";
import type { PermissionCode } from "@repo/shared-schema/v1/permissions";
import {
  dashboardChildRouteItems,
  dashboardRouteItems,
  firstAccessibleDashboardPath,
  sidebarPathForLocation,
  visibleDashboardSidebarSections,
} from "../src/routes/dashboardRouteRegistry";

const can =
  (...grants: PermissionCode[]) =>
  (permission: PermissionCode) =>
    grants.includes(permission);

test("all matrix destinations are distinct and dashboard paths are basename-relative", () => {
  assert.equal(dashboardRouteItems.length, 17);
  assert.equal(
    new Set(dashboardRouteItems.map((route) => route.path)).size,
    17,
  );
  assert.equal(
    new Set(dashboardRouteItems.map((route) => route.title)).size,
    17,
  );
  assert.ok(
    dashboardRouteItems.every((route) => !route.path.startsWith("/dashboard")),
  );
  assert.ok(
    dashboardChildRouteItems.every(
      (route) => !route.path.startsWith("/dashboard"),
    ),
  );
  assert.ok(
    dashboardRouteItems.some(
      (route) =>
        route.path === "/hcp-requests" &&
        route.permission === "hcp_requests.view",
    ),
  );
  assert.ok(
    dashboardRouteItems.some(
      (route) => route.path === "/news" && route.permission === "news.view",
    ),
  );
});

test("create and edit child routes keep parent selection and require view plus action", () => {
  const expectedRoutes = [
    ["/users/create", "/users", ["cms_staff.view", "cms_staff.create"]],
    ["/users/:id/edit", "/users", ["cms_staff.view", "cms_staff.update"]],
    ["/roles/create", "/roles", ["roles.view", "roles.create"]],
    ["/roles/:id/edit", "/roles", ["roles.view", "roles.update"]],
    [
      "/product-categories/create",
      "/product-categories",
      ["product_categories.view", "product_categories.create"],
    ],
    [
      "/product-categories/:id/edit",
      "/product-categories",
      ["product_categories.view", "product_categories.update"],
    ],
    ["/products/create", "/products", ["products.view", "products.create"]],
    ["/products/:id/edit", "/products", ["products.view", "products.update"]],
  ] as const;

  for (const [path, parentPath, permissions] of expectedRoutes) {
    const route = dashboardChildRouteItems.find(
      (candidate) => candidate.path === path,
    );
    assert.ok(route, `${path} route should be registered`);
    assert.equal(route.parentPath, parentPath);
    assert.deepEqual([...route.permissions], permissions);
  }

  assert.equal(sidebarPathForLocation("/users/create"), "/users");
  assert.equal(
    sidebarPathForLocation("/users/3f583de7-0b04-4a80-94a1-8d6e40239b23/edit"),
    "/users",
  );
  assert.equal(
    sidebarPathForLocation("/product-categories/create"),
    "/product-categories",
  );
  assert.equal(
    sidebarPathForLocation("/product-categories/12/edit"),
    "/product-categories",
  );
  assert.equal(sidebarPathForLocation("/products/create"), "/products");
  assert.equal(sidebarPathForLocation("/products/12/edit"), "/products");
});

test("product-only and category-only menus hide other leaves and empty sections", () => {
  const product = visibleDashboardSidebarSections(can("products.view"));
  assert.equal(product.length, 1);
  assert.equal(product[0].title, "Content Management");
  assert.equal(product[0].nodes.length, 1);
  const productNode = product[0].nodes[0];
  assert.equal(productNode.type, "parent");
  if (productNode.type === "parent") {
    assert.deepEqual(
      productNode.children.map((child) => child.path),
      ["/products"],
    );
  }

  const category = visibleDashboardSidebarSections(
    can("product_categories.view"),
  );
  const categoryNode = category[0].nodes[0];
  assert.equal(categoryNode.type, "parent");
  if (categoryNode.type === "parent") {
    assert.deepEqual(
      categoryNode.children.map((child) => child.path),
      ["/product-categories"],
    );
  }
});

test("default navigation follows visible sidebar order and no grants return no access", () => {
  assert.equal(firstAccessibleDashboardPath(can("products.view")), "/products");
  assert.equal(
    firstAccessibleDashboardPath(can("roles.view", "products.view")),
    "/roles",
  );
  assert.equal(
    firstAccessibleDashboardPath(can("dashboard.view", "roles.view")),
    "/overview",
  );
  assert.equal(firstAccessibleDashboardPath(can()), null);
  assert.deepEqual(visibleDashboardSidebarSections(can()), []);
});
