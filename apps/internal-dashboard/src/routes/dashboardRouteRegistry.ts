import type { PermissionCode } from "@repo/shared-schema/v1/permissions";

export type DashboardRouteGroup =
  | "Admin Management"
  | "NMD Access"
  | "NMD Access Request"
  | "Product Management"
  | "News & Insight Management";

export type DashboardRouteItem = {
  path: `/${string}`;
  label: string;
  title: string;
  permission: PermissionCode;
  adminOnly?: boolean;
  group: DashboardRouteGroup;
};

export type DashboardChildRouteItem = {
  path: `/${string}`;
  parentPath: (typeof dashboardRouteItems)[number]["path"];
  title: string;
  permissions: readonly PermissionCode[];
};

export type SidebarLeaf = {
  type: "leaf";
  path: (typeof dashboardRouteItems)[number]["path"];
  label?: string;
};

export type SidebarParent = {
  type: "parent";
  key: string;
  label: string;
  children: SidebarLeaf[];
};

export type SidebarNode = SidebarLeaf | SidebarParent;

export type SidebarSection = {
  title: "Admin Management" | "Content Management" | "NMD Access";
  nodes: SidebarNode[];
};

export const dashboardRouteItems = [
  {
    path: "/overview",
    label: "Dashboard",
    title: "Dashboard",
    permission: "dashboard.view",
    group: "Admin Management",
  },
  {
    path: "/settings",
    label: "Site settings",
    title: "Site settings",
    permission: "dashboard.view",
    group: "Admin Management",
    adminOnly: true,
  },
  {
    path: "/nmd/overview",
    label: "Overview",
    title: "NMD Overview",
    permission: "nmd_dashboard.view",
    group: "NMD Access",
  },
  {
    path: "/nmd/profile",
    label: "Profile",
    title: "NMD Profile",
    permission: "nmd_profile.view",
    group: "NMD Access",
  },
  {
    path: "/users",
    label: "CMS Staff",
    title: "CMS Staff",
    permission: "cms_staff.view",
    group: "Admin Management",
  },
  {
    path: "/roles",
    label: "Role Management",
    title: "Role Management",
    permission: "roles.view",
    group: "Admin Management",
  },
  {
    path: "/nmd-requests",
    label: "NMD Access Request",
    title: "NMD Access Request",
    permission: "nmd_requests.view",
    group: "NMD Access Request",
  },
  {
    path: "/products",
    label: "Product",
    title: "Products",
    permission: "products.view",
    group: "Product Management",
  },
  {
    path: "/product-categories",
    label: "Category",
    title: "Product Categories",
    permission: "product_categories.view",
    group: "Product Management",
  },
  {
    path: "/news",
    label: "News & Insight",
    title: "News & Insights",
    permission: "news.view",
    group: "News & Insight Management",
  },
  {
    path: "/media",
    label: "Media Library",
    title: "Media Library",
    permission: "media_assets.view",
    group: "News & Insight Management",
  },
  {
    path: "/news-categories",
    label: "Category",
    title: "News & Insight Categories",
    permission: "news_categories.view",
    group: "News & Insight Management",
  },
] as const satisfies readonly DashboardRouteItem[];

export const dashboardChildRouteItems = [
  {
    path: "/nmd-requests/:id",
    parentPath: "/nmd-requests",
    title: "NMD Access Request Detail",
    permissions: ["nmd_requests.view"],
  },
  {
    path: "/users/create",
    parentPath: "/users",
    title: "Add CMS Staff",
    permissions: ["cms_staff.view", "cms_staff.create"],
  },
  {
    path: "/users/:id/edit",
    parentPath: "/users",
    title: "Edit CMS Staff",
    permissions: ["cms_staff.view", "cms_staff.update"],
  },
  {
    path: "/roles/create",
    parentPath: "/roles",
    title: "Add Role",
    permissions: ["roles.view", "roles.create"],
  },
  {
    path: "/roles/:id/edit",
    parentPath: "/roles",
    title: "Edit Role",
    permissions: ["roles.view", "roles.update"],
  },
  {
    path: "/product-categories/create",
    parentPath: "/product-categories",
    title: "Add Product Category",
    permissions: ["product_categories.view", "product_categories.create"],
  },
  {
    path: "/product-categories/:id/edit",
    parentPath: "/product-categories",
    title: "Edit Product Category",
    permissions: ["product_categories.view", "product_categories.update"],
  },
  {
    path: "/products/create",
    parentPath: "/products",
    title: "Add Product",
    permissions: ["products.view", "products.create"],
  },
  {
    path: "/products/:id/edit",
    parentPath: "/products",
    title: "Edit Product",
    permissions: ["products.view", "products.update"],
  },
  {
    path: "/news/create",
    parentPath: "/news",
    title: "Add News & Insight",
    permissions: ["news.view", "news.create"],
  },
  {
    path: "/news/:id/edit",
    parentPath: "/news",
    title: "Edit News & Insight",
    permissions: ["news.view", "news.update"],
  },
  {
    path: "/news-categories/create",
    parentPath: "/news-categories",
    title: "Add News Category",
    permissions: ["news_categories.view", "news_categories.create"],
  },
  {
    path: "/news-categories/:id/edit",
    parentPath: "/news-categories",
    title: "Edit News Category",
    permissions: ["news_categories.view", "news_categories.update"],
  },
] as const satisfies readonly DashboardChildRouteItem[];

export const defaultDashboardPath = "/overview";

const routeByPath = new Map(
  dashboardRouteItems.map((route) => [route.path, route]),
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
  if (routeByPath.has(pathname as (typeof dashboardRouteItems)[number]["path"]))
    return pathname;

  const childRoute = dashboardChildRouteItems.find((route) =>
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
        children: [
          { type: "leaf", path: "/products" },
          { type: "leaf", path: "/product-categories" },
        ],
      },
      {
        type: "parent",
        key: "news-insight-management",
        label: "News & Insight Management",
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
  route: DashboardRouteItem,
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
