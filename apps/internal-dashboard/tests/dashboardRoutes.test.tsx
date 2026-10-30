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
  assert.equal(dashboardRouteItems.length, 24);
  assert.equal(
    new Set(dashboardRouteItems.map((route) => route.path)).size,
    24,
  );
  assert.equal(
    new Set(dashboardRouteItems.map((route) => route.title)).size,
    24,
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
  assert.ok(
    dashboardRouteItems.some(
      (route) =>
        route.path === "/hcp/premium-content" &&
        route.permission === "hcp_premium_content.view",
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

test("management menus require write access beyond view permission", () => {
  const product = visibleDashboardSidebarSections(can("products.view"));
  assert.deepEqual(product, []);

  const writableProduct = visibleDashboardSidebarSections(
    can("products.view", "products.update"),
  );
  assert.equal(writableProduct.length, 1);
  assert.equal(writableProduct[0].title, "Content Management");
  assert.equal(writableProduct[0].nodes.length, 1);
  const productNode = writableProduct[0].nodes[0];
  assert.equal(productNode.type, "parent");
  if (productNode.type === "parent") {
    assert.deepEqual(
      productNode.children.map((child) => child.path),
      ["/products"],
    );
  }

  const category = visibleDashboardSidebarSections(
    can("product_categories.view", "product_categories.create"),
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

test("HCP Access menu exposes view-only portal items separately from management", () => {
  const hcpSections = visibleDashboardSidebarSections(
    can(
      "hcp_dashboard.view",
      "hcp_medical_information.view",
      "hcp_journals.view",
      "hcp_premium_content.view",
      "hcp_profile.view",
      "spaces.view",
      "ai_assistant.view",
    ),
  );

  assert.equal(hcpSections.length, 1);
  assert.equal(hcpSections[0].title, "HCP Access");
  assert.deepEqual(
    hcpSections[0].nodes.map((node) => {
      assert.equal(node.type, "leaf");
      return node.type === "leaf" ? [node.path, node.label] : null;
    }),
    [
      ["/hcp/overview", undefined],
      ["/hcp/medical-information", undefined],
      ["/hcp/journals", undefined],
      ["/hcp/premium-content", undefined],
      ["/hcp/spaces", undefined],
      ["/hcp/dexan-ai", undefined],
      ["/hcp/profile", undefined],
    ],
  );
});

test("default navigation follows visible sidebar order and no grants return no access", () => {
  assert.equal(firstAccessibleDashboardPath(can("products.view")), null);
  assert.equal(
    firstAccessibleDashboardPath(can("products.view", "products.update")),
    "/products",
  );
  assert.equal(
    firstAccessibleDashboardPath(can("roles.view", "products.view")),
    null,
  );
  assert.equal(
    firstAccessibleDashboardPath(can("dashboard.view", "roles.view", "roles.update")),
    "/overview",
  );
  assert.equal(
    firstAccessibleDashboardPath(
      can(
        "hcp_dashboard.view",
        "hcp_journals.view",
        "hcp_premium_content.view",
      ),
    ),
    "/hcp/overview",
  );
  assert.equal(firstAccessibleDashboardPath(can()), null);
  assert.deepEqual(visibleDashboardSidebarSections(can()), []);
});

test("HCP space detail keeps Spaces selected and only requires HCP view access", () => {
  const route = dashboardChildRouteItems.find((item) => item.path === "/hcp/spaces/:id");
  assert.deepEqual(route?.permissions, ["spaces.view"]);
  assert.equal(sidebarPathForLocation("/hcp/spaces/13061e87-5fe0-48b8-84e4-3bf8a53d51a7"), "/hcp/spaces");
});

test("HCP premium detail uses portal permission and keeps the premium menu selected", () => {
  const route = dashboardChildRouteItems.find(item => item.path === "/hcp/premium-content/:id");
  assert.deepEqual(route?.permissions, ["hcp_premium_content.view"]);
  assert.equal(sidebarPathForLocation("/hcp/premium-content/42"), "/hcp/premium-content");
});

test("HCP journal detail uses the portal grant rather than administrator journal access", () => {
  const route = dashboardChildRouteItems.find(item => item.path === "/hcp/journals/:id");
  assert.deepEqual(route?.permissions, ["hcp_journals.view"]);
  assert.equal(sidebarPathForLocation("/hcp/journals/42"), "/hcp/journals");
});
