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

const can = (...grants: PermissionCode[]) => (permission: PermissionCode) =>
  grants.includes(permission);

test("dashboard routes are unique and feature-removed destinations are absent", () => {
  assert.equal(new Set(dashboardRouteItems.map((route) => route.path)).size, dashboardRouteItems.length);
  assert.equal(new Set(dashboardRouteItems.map((route) => route.title)).size, dashboardRouteItems.length);
  assert.ok(dashboardRouteItems.every((route) => !route.path.startsWith("/dashboard")));
  assert.ok(dashboardChildRouteItems.every((route) => !route.path.startsWith("/dashboard")));
  assert.ok(!dashboardRouteItems.some((route) => /spaces|posts|assistant/i.test(route.path)));
  assert.ok(!dashboardChildRouteItems.some((route) => /spaces|posts|assistant/i.test(route.path)));
});

test("create and edit child routes keep parent selection", () => {
  assert.equal(sidebarPathForLocation("/users/create"), "/users");
  assert.equal(sidebarPathForLocation("/users/123/edit"), "/users");
  assert.equal(sidebarPathForLocation("/products/create"), "/products");
  assert.equal(sidebarPathForLocation("/products/12/edit"), "/products");
});

test("management menus require write access beyond view permission", () => {
  assert.deepEqual(visibleDashboardSidebarSections(can("products.view")), []);
  const sections = visibleDashboardSidebarSections(can("products.view", "products.update"));
  assert.equal(sections.length, 1);
  assert.equal(sections[0].title, "Content Management");
});

test("NMD access retains profile and overview only", () => {
  const sections = visibleDashboardSidebarSections(can("nmd_dashboard.view", "nmd_profile.view"));
  assert.equal(sections[0]?.title, "NMD Access");
  assert.deepEqual(sections[0]?.nodes.map((node) => node.type === "leaf" ? node.path : null), ["/nmd/overview", "/nmd/profile"]);
});

test("default navigation follows visible sidebar order", () => {
  assert.equal(firstAccessibleDashboardPath(can()), null);
  assert.equal(firstAccessibleDashboardPath(can("nmd_dashboard.view", "nmd_profile.view")), "/nmd/overview");
});

test("newsroom overview is the first accessible staff route, without adding grants", () => {
  assert.equal(firstAccessibleDashboardPath(can("dashboard.view", "news.view", "news.publish")), "/overview");
  assert.equal(firstAccessibleDashboardPath(can("dashboard.view", "news.view", "news.create")), "/overview");
  assert.equal(firstAccessibleDashboardPath(can("dashboard.view", "cms_staff.view", "roles.view")), "/overview");
  assert.equal(firstAccessibleDashboardPath(can("news.view")), "/news");
  assert.equal(firstAccessibleDashboardPath(can("cms_staff.view", "roles.view")), "/users");
  assert.equal(firstAccessibleDashboardPath(can("nmd_profile.view", "news.view")), "/news");
  assert.equal(firstAccessibleDashboardPath(can("news.publish")), null);
});

test("media library requires both editorial news and asset view, including read-only users", () => {
  const paths = (...permissions: PermissionCode[]) => visibleDashboardSidebarSections(can(...permissions))
    .flatMap(section => section.nodes.flatMap(node => node.type === "leaf" ? [node.path] : node.children.map(child => child.path)));
  assert.ok(!paths("news.view").includes("/media"));
  assert.ok(!paths("media_assets.view").includes("/media"));
  assert.ok(paths("news.view", "media_assets.view").includes("/media"));
  assert.ok(paths("news.view", "media_assets.view", "media_assets.update").includes("/media"));
});
