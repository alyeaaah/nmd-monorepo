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

test("catalog sidebar is fail-closed and viewers can see the read-only list only when enabled", () => {
  const flatten = (sections: ReturnType<typeof visibleDashboardSidebarSections>) => sections.flatMap(section => section.nodes.flatMap(node => node.type === "leaf" ? [node.path] : node.children.map(child => child.path)));
  assert.deepEqual(visibleDashboardSidebarSections(can("products.view","products.update")), []);
  assert.deepEqual(flatten(visibleDashboardSidebarSections(can("products.view"), false, true)), ["/products"]);
  assert.deepEqual(flatten(visibleDashboardSidebarSections(can("products.view","products.update","product_categories.view","product_categories.update"), false, false)), []);
  assert.equal(firstAccessibleDashboardPath(can("products.view"), false, true), "/products");
  assert.equal(firstAccessibleDashboardPath(can("products.view"), false, false), null);
  assert.deepEqual(flatten(visibleDashboardSidebarSections(can("news.view","products.view"), false, false)), ["/news"]);
});

test("legacy NMD permissions cannot reveal retired routes or sidebar items", () => {
  assert.deepEqual(visibleDashboardSidebarSections(can("nmd_dashboard.view", "nmd_profile.view","nmd_requests.view")), []);
  assert.ok(!dashboardRouteItems.some(route => /^\/nmd/.test(route.path)));
  assert.ok(!dashboardChildRouteItems.some(route => /^\/nmd/.test(route.path)));
});

test("default navigation follows visible sidebar order", () => {
  assert.equal(firstAccessibleDashboardPath(can()), null);
  assert.equal(firstAccessibleDashboardPath(can("nmd_dashboard.view", "nmd_profile.view")), null);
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

test("catalog settings remain reachable to administrators independent of catalog grants", () => {
  const paths = (admin: boolean) => visibleDashboardSidebarSections(can("dashboard.view","roles.view","roles.update"), admin)
    .flatMap(section => section.nodes.flatMap(node => node.type === "leaf" ? [node.path] : node.children.map(child => child.path)));
  assert.ok(paths(true).includes("/settings"));
  assert.ok(!paths(false).includes("/settings"));
  assert.equal(firstAccessibleDashboardPath(can(), true), "/settings");
  assert.equal(sidebarPathForLocation("/settings"), "/settings");
});

test("public signup review is visible only to administrators", () => {
  for (const admin of [true,false]) {
    const paths=visibleDashboardSidebarSections(()=>true,admin).flatMap(section=>section.nodes.flatMap(node=>node.type==="leaf"?[node.path]:node.children.map(child=>child.path)));
    assert.equal(paths.includes("/public-accounts"),admin);
  }
  assert.ok(dashboardRouteItems.some(route=>route.path==="/public-accounts" && "adminOnly" in route && route.adminOnly));
});
