import React, { type ReactNode } from "react";
import {
  DashboardOutlined,
  FolderOpenOutlined,
  ProfileOutlined,
  ProductOutlined,
  ReadOutlined,
  PictureOutlined,
  SolutionOutlined,
  SettingOutlined,
  TeamOutlined,
  UserSwitchOutlined,
} from "@ant-design/icons";
import type { PermissionCode } from "@repo/shared-schema/v1/permissions";
import { RoleCreatePage } from "../pages/roles/RoleCreatePage";
import { RoleEditPage } from "../pages/roles/RoleEditPage";
import { RoleListPage } from "../pages/roles/RoleListPage";
import { StaffCreatePage } from "../pages/staff/StaffCreatePage";
import { StaffEditPage } from "../pages/staff/StaffEditPage";
import { StaffListPage } from "../pages/staff/StaffListPage";
import { ProductListPage } from "../pages/products/ProductListPage";
import { ProductCreatePage } from "../pages/products/ProductCreatePage";
import { ProductEditPage } from "../pages/products/ProductEditPage";
import { MediaLibraryPage } from "../pages/media/MediaLibraryPage";
import { NewsListPage } from "../pages/news/NewsListPage";
import { NewsCreatePage } from "../pages/news/NewsCreatePage";
import { NewsEditPage } from "../pages/news/NewsEditPage";
import { ProductCategoryListPage } from "../pages/product-categories/ProductCategoryListPage";
import { ProductCategoryCreatePage } from "../pages/product-categories/ProductCategoryCreatePage";
import { ProductCategoryEditPage } from "../pages/product-categories/ProductCategoryEditPage";
import { NewsCategoryListPage } from "../pages/news-categories/NewsCategoryListPage";
import { NewsCategoryCreatePage } from "../pages/news-categories/NewsCategoryCreatePage";
import { NewsCategoryEditPage } from "../pages/news-categories/NewsCategoryEditPage";
import { DashboardOverviewPage } from "../pages/dashboard/DashboardOverviewPage";
import { HcpOverviewPage } from "../pages/nmd-overview/HcpOverviewPage";
import { HcpProfilePage } from "../pages/nmd-profile/HcpProfilePage";
import { HcpRequestListPage } from "../pages/nmd-requests/HcpRequestListPage";
import { HcpRequestDetailPage } from "../pages/nmd-requests/HcpRequestDetailPage";
import { CatalogSettingsPage } from "../pages/settings/CatalogSettingsPage";
import { dashboardChildRouteItems } from "./dashboardRouteRegistry";

export type DashboardRouteGroup =
  | "Admin Management"
  | "NMD Access"
  | "NMD Access Request"
  | "Product Management"
  | "News & Insight Management";

export type DashboardRouteDefinition = {
  path: `/${string}`;
  label: string;
  title: string;
  permission: PermissionCode;
  adminOnly?: boolean;
  icon: ReactNode;
  group: DashboardRouteGroup;
  element: ReactNode;
};

export type DashboardChildRouteDefinition = {
  path: `/${string}`;
  parentPath: (typeof dashboardRoutes)[number]["path"];
  title: string;
  permissions: readonly PermissionCode[];
  element: ReactNode;
};

export type SidebarLeaf = {
  type: "leaf";
  path: (typeof dashboardRoutes)[number]["path"];
  label?: string;
};

export type SidebarParent = {
  type: "parent";
  key: string;
  label: string;
  icon: ReactNode;
  children: SidebarLeaf[];
};

export type SidebarNode = SidebarLeaf | SidebarParent;

export type SidebarSection = {
  title: "Admin Management" | "Content Management" | "NMD Access";
  nodes: SidebarNode[];
};

export const dashboardRoutes = [
  {
    path: "/overview",
    label: "Dashboard",
    title: "Dashboard",
    permission: "dashboard.view",
    icon: <DashboardOutlined />,
    group: "Admin Management",
    element: <DashboardOverviewPage />,
  },
  {
    path: "/settings",
    label: "Site settings",
    title: "Site settings",
    permission: "dashboard.view",
    group: "Admin Management",
    adminOnly: true,
    icon: <SettingOutlined />,
    element: <CatalogSettingsPage />,
  },
  {
    path: "/nmd/overview",
    label: "Overview",
    title: "NMD Overview",
    permission: "nmd_dashboard.view",
    icon: <SolutionOutlined />,
    group: "NMD Access",
    element: <HcpOverviewPage />,
  },
  {
    path: "/nmd/profile",
    label: "Profile",
    title: "NMD Profile",
    permission: "nmd_profile.view",
    icon: <ProfileOutlined />,
    group: "NMD Access",
    element: <HcpProfilePage />,
  },
  {
    path: "/users",
    label: "CMS Staff",
    title: "CMS Staff",
    permission: "cms_staff.view",
    icon: <TeamOutlined />,
    group: "Admin Management",
    element: <StaffListPage />,
  },
  {
    path: "/roles",
    label: "Role Management",
    title: "Role Management",
    permission: "roles.view",
    icon: <UserSwitchOutlined />,
    group: "Admin Management",
    element: <RoleListPage />,
  },
  {
    path: "/nmd-requests",
    label: "NMD Access Request",
    title: "NMD Access Request",
    permission: "nmd_requests.view",
    icon: <SolutionOutlined />,
    group: "NMD Access Request",
    element: <HcpRequestListPage />,
  },
  {
    path: "/products",
    label: "Product",
    title: "Products",
    permission: "products.view",
    icon: <ProductOutlined />,
    group: "Product Management",
    element: <ProductListPage />,
  },
  {
    path: "/product-categories",
    label: "Category",
    title: "Product Categories",
    permission: "product_categories.view",
    icon: <FolderOpenOutlined />,
    group: "Product Management",
    element: <ProductCategoryListPage />,
  },
  {
    path: "/news",
    label: "News & Insight",
    title: "News & Insights",
    permission: "news.view",
    icon: <ReadOutlined />,
    group: "News & Insight Management",
    element: <NewsListPage />,
  },
  {
    path: "/media",
    label: "Media Library",
    title: "Media Library",
    permission: "media_assets.view",
    icon: <PictureOutlined />,
    group: "News & Insight Management",
    element: <MediaLibraryPage />,
  },
  {
    path: "/news-categories",
    label: "Category",
    title: "News & Insight Categories",
    permission: "news_categories.view",
    icon: <FolderOpenOutlined />,
    group: "News & Insight Management",
    element: <NewsCategoryListPage />,
  },
] as const satisfies readonly DashboardRouteDefinition[];

const childRouteElements: Record<
  (typeof dashboardChildRouteItems)[number]["path"],
  ReactNode
> = {
  "/nmd-requests/:id": <HcpRequestDetailPage />,
  "/users/create": <StaffCreatePage />,
  "/users/:id/edit": <StaffEditPage />,
  "/roles/create": <RoleCreatePage />,
  "/roles/:id/edit": <RoleEditPage />,
  "/product-categories/create": <ProductCategoryCreatePage />,
  "/product-categories/:id/edit": <ProductCategoryEditPage />,
  "/products/create": <ProductCreatePage />,
  "/products/:id/edit": <ProductEditPage />,
  "/news/create": <NewsCreatePage />,
  "/news/:id/edit": <NewsEditPage />,
  "/news-categories/create": <NewsCategoryCreatePage />,
  "/news-categories/:id/edit": <NewsCategoryEditPage />,
};

export const dashboardChildRoutes = dashboardChildRouteItems.map((route) => ({
  ...route,
  element: childRouteElements[route.path],
})) satisfies readonly DashboardChildRouteDefinition[];

export const defaultDashboardPath = "/overview";

const routeByPath = new Map(
  dashboardRoutes.map((route) => [route.path, route]),
);

function matchesRoutePattern(pattern: string, pathname: string) {
  const patternParts = pattern.split("/").filter(Boolean);
  const pathParts = pathname.split("/").filter(Boolean);
  if (patternParts.length !== pathParts.length) return false;

  return patternParts.every(
    (part, index) => part.startsWith(":") || part === pathParts[index],
  );
}

export function sidebarPathForLocation(pathname: string) {
  if (routeByPath.has(pathname as (typeof dashboardRoutes)[number]["path"]))
    return pathname;

  const childRoute = dashboardChildRoutes.find((route) =>
    matchesRoutePattern(route.path, pathname),
  );
  return childRoute?.parentPath ?? pathname;
}

export const dashboardSidebarSections: SidebarSection[] = [
  {
    title: "Content Management",
    nodes: [
      { type: "leaf", path: "/overview" },
      {
        type: "parent",
        key: "admin-management",
        label: "Admin Management",
        icon: routeByPath.get("/users")?.icon,
        children: [
          { type: "leaf", path: "/users" },
          { type: "leaf", path: "/roles" },
          { type: "leaf", path: "/settings" },
        ],
      },
      {
        type: "parent",
        key: "product-management",
        label: "Product Management",
        icon: routeByPath.get("/products")?.icon,
        children: [
          { type: "leaf", path: "/products" },
          { type: "leaf", path: "/product-categories" },
        ],
      },
      {
        type: "parent",
        key: "news-insight-management",
        label: "News & Insight Management",
        icon: routeByPath.get("/news")?.icon,
        children: [
          { type: "leaf", path: "/news" },
          { type: "leaf", path: "/media" },
          { type: "leaf", path: "/news-categories" },
        ],
      },
    ],
  },
  {
    title: "NMD Access",
    nodes: [
      { type: "leaf", path: "/nmd/overview" },
      { type: "leaf", path: "/nmd/profile" },
    ],
  },
];

function resourceForPermission(permission: PermissionCode) {
  return permission.split(".")[0];
}

function hasWriteAccessForRoute(
  route: DashboardRouteDefinition,
  canAccess: (permission: PermissionCode) => boolean,
) {
  if (route.path === "/media") return canAccess("news.view");
  if (["/overview", "/news", "/users", "/roles", "/settings", "/products"].includes(route.path)) return true;
  const resource = resourceForPermission(route.permission);
  return (["create", "update", "delete"] as const).some((action) =>
    canAccess(`${resource}.${action}` as PermissionCode),
  );
}

export function visibleDashboardSidebarSections(
  canAccess: (permission: PermissionCode) => boolean,
  isAdministrator = false,
  showProducts = false,
): SidebarSection[] {
  return dashboardSidebarSections.flatMap((section) => {
    const isManagementSection =
      section.title === "Admin Management" ||
      section.title === "Content Management";
    const nodes = section.nodes.flatMap((node): SidebarNode[] => {
      if (node.type === "leaf") {
        const route = routeByPath.get(node.path);
        if (!route || !canAccess(route.permission)) return [];
        if (isManagementSection && route.path === "/overview") {
          return [node];
        }
        if (isManagementSection && !hasWriteAccessForRoute(route, canAccess)) {
          return [];
        }
        return [node];
      }

      const children = node.children.filter((child) => {
        const route = routeByPath.get(child.path);
        return (
          route &&
          (route.group !== "Product Management" || showProducts) &&
          (route.path === "/settings" ? isAdministrator : canAccess(route.permission)) &&
          (!isManagementSection || hasWriteAccessForRoute(route, canAccess))
        );
      });
      return children.length > 0 ? [{ ...node, children }] : [];
    });

    return nodes.length > 0 ? [{ ...section, nodes }] : [];
  });
}

export function firstAccessibleDashboardPath(
  canAccess: (permission: PermissionCode) => boolean,
  isAdministrator = false,
  showProducts = false,
) {
  for (const section of visibleDashboardSidebarSections(canAccess, isAdministrator, showProducts)) {
    for (const node of section.nodes) {
      const leaves = node.type === "leaf" ? [node] : node.children;
      for (const leaf of leaves) {
        const route = routeByPath.get(leaf.path);
        if (route && (route.path === "/settings" ? isAdministrator : canAccess(route.permission))) return route.path;
      }
    }
  }

  return null;
}

export const dashboardRouteGroups = [
  "Admin Management",
  "NMD Access",
  "NMD Access Request",
  "Product Management",
  "News & Insight Management",
] as const satisfies readonly DashboardRouteGroup[];
