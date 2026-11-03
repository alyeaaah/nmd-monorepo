import type { PermissionCode } from "@repo/shared-schema/v1/permissions";

export type DashboardRouteGroup =
  | "Admin Management"
  | "HCP Access"
  | "HCP Access Request"
  | "Safety Report"
  | "Spaces"
  | "AI Assistant"
  | "Product Management"
  | "News & Insight Management"
  | "Journal Management"
  | "Premium Content Management";

export type DashboardRouteItem = {
  path: `/${string}`;
  label: string;
  title: string;
  permission: PermissionCode;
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
  title: "Admin Management" | "Content Management" | "HCP Access";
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
    path: "/hcp/overview",
    label: "Overview",
    title: "HCP Overview",
    permission: "hcp_dashboard.view",
    group: "HCP Access",
  },
  {
    path: "/hcp/medical-information",
    label: "Request Medical Information",
    title: "Request Medical Information",
    permission: "hcp_medical_information.view",
    group: "HCP Access",
  },
  {
    path: "/hcp/journals",
    label: "Journal library",
    title: "HCP Journal Library",
    permission: "hcp_journals.view",
    group: "HCP Access",
  },
  {
    path: "/hcp/premium-content",
    label: "Premium content",
    title: "HCP Premium Content",
    permission: "hcp_premium_content.view",
    group: "HCP Access",
  },
  {
    path: "/hcp/spaces",
    label: "Spaces",
    title: "HCP Spaces",
    permission: "spaces.view",
    group: "HCP Access",
  },
  {
    path: "/hcp/dexan-ai",
    label: "Dexan AI",
    title: "Dexan AI",
    permission: "ai_assistant.view",
    group: "HCP Access",
  },
  {
    path: "/hcp/profile",
    label: "Profile",
    title: "HCP Profile",
    permission: "hcp_profile.view",
    group: "HCP Access",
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
    path: "/hcp-requests",
    label: "HCP Access Request",
    title: "HCP Access Request",
    permission: "hcp_requests.view",
    group: "HCP Access Request",
  },
  {
    path: "/safety/side-effects",
    label: "Side Effect",
    title: "Side Effect Reports",
    permission: "safety_side_effects.view",
    group: "Safety Report",
  },
  {
    path: "/safety/quality-issues",
    label: "Quality Issue",
    title: "Quality Issue Reports",
    permission: "safety_quality_issues.view",
    group: "Safety Report",
  },
  {
    path: "/safety/medical-information",
    label: "Request Medical Information",
    title: "Medical Information Requests",
    permission: "safety_medical_information.view",
    group: "Safety Report",
  },
  {
    path: "/spaces",
    label: "Space Management",
    title: "Space Management",
    permission: "space_management.view",
    group: "Spaces",
  },
  {
    path: "/posts",
    label: "Post Management",
    title: "Post Management",
    permission: "post_management.view",
    group: "Spaces",
  },
  {
    path: "/ai-assistant",
    label: "AI Assistant",
    title: "AI Assistant",
    // HCP roles hold ai_assistant.view for Dexan AI; the admin settings page
    // needs the management grant so HCPs can't open it (QA #47).
    permission: "ai_assistant.update",
    group: "AI Assistant",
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
    path: "/news-categories",
    label: "Category",
    title: "News & Insight Categories",
    permission: "news_categories.view",
    group: "News & Insight Management",
  },
  {
    path: "/journals",
    label: "Journal",
    title: "Journals",
    permission: "journals.view",
    group: "Journal Management",
  },
  {
    path: "/journal-categories",
    label: "Category",
    title: "Journal Categories",
    permission: "journal_categories.view",
    group: "Journal Management",
  },
  {
    path: "/premium-content",
    label: "Premium Content",
    title: "Premium Content Management",
    permission: "premium_content.view",
    group: "Premium Content Management",
  },
] as const satisfies readonly DashboardRouteItem[];

export const dashboardChildRouteItems = [
  {
    path: "/hcp/spaces/:id",
    parentPath: "/hcp/spaces",
    title: "Space posts",
    permissions: ["spaces.view"],
  },
  {
    path: "/spaces/create",
    parentPath: "/spaces",
    title: "Add Space",
    permissions: ["space_management.view", "space_management.create"],
  },
  {
    path: "/spaces/:id/edit",
    parentPath: "/spaces",
    title: "Edit Space",
    permissions: ["space_management.view", "space_management.update"],
  },
  {
    path: "/spaces/:id/requests/:membershipId",
    parentPath: "/spaces",
    title: "Join Request Detail",
    permissions: ["space_management.view", "space_members.view"],
  },
  {
    path: "/spaces/:id",
    parentPath: "/spaces",
    title: "Space Detail",
    permissions: ["space_management.view"],
  },
  {
    path: "/hcp-requests/:id",
    parentPath: "/hcp-requests",
    title: "HCP Access Request Detail",
    permissions: ["hcp_requests.view"],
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
  {
    path: "/journals/create",
    parentPath: "/journals",
    title: "Add Journal Library",
    permissions: ["journals.view", "journals.create"],
  },
  {
    path: "/journals/:id/edit",
    parentPath: "/journals",
    title: "Edit Journal Library",
    permissions: ["journals.view", "journals.update"],
  },
  {
    path: "/hcp/premium-content/:id",
    parentPath: "/hcp/premium-content",
    title: "Premium Content Detail",
    permissions: ["hcp_premium_content.view"],
  },
  {
    path: "/hcp/medical-information/:id",
    parentPath: "/hcp/medical-information",
    title: "Medical Information Detail",
    permissions: ["hcp_medical_information.view"],
  },
  {
    path: "/hcp/journals/:id",
    parentPath: "/hcp/journals",
    title: "Journal Detail",
    permissions: ["hcp_journals.view"],
  },
  {
    path: "/journal-categories/create",
    parentPath: "/journal-categories",
    title: "Add Journal Category",
    permissions: ["journal_categories.view", "journal_categories.create"],
  },
  {
    path: "/journal-categories/:id/edit",
    parentPath: "/journal-categories",
    title: "Edit Journal Category",
    permissions: ["journal_categories.view", "journal_categories.update"],
  },
  {
    path: "/premium-content/create",
    parentPath: "/premium-content",
    title: "Add Premium Content",
    permissions: ["premium_content.view", "premium_content.create"],
  },
  {
    path: "/premium-content/:id/edit",
    parentPath: "/premium-content",
    title: "Edit Premium Content",
    permissions: ["premium_content.view", "premium_content.update"],
  },
  {
    path: "/safety/side-effects/:id",
    parentPath: "/safety/side-effects",
    title: "Side Effect Report Detail",
    permissions: ["safety_side_effects.view"],
  },
  {
    path: "/safety/side-effects/:id/edit",
    parentPath: "/safety/side-effects",
    title: "Edit Side Effect Report",
    permissions: ["safety_side_effects.view", "safety_side_effects.update"],
  },
  {
    path: "/safety/quality-issues/:id",
    parentPath: "/safety/quality-issues",
    title: "Quality Issue Report Detail",
    permissions: ["safety_quality_issues.view"],
  },
  {
    path: "/safety/quality-issues/:id/edit",
    parentPath: "/safety/quality-issues",
    title: "Edit Quality Issue Report",
    permissions: ["safety_quality_issues.view", "safety_quality_issues.update"],
  },
  {
    path: "/safety/medical-information/:id",
    parentPath: "/safety/medical-information",
    title: "Medical Information Detail",
    permissions: ["safety_medical_information.view"],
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
    title: "Admin Management",
    nodes: [
      { type: "leaf", path: "/overview" },
      { type: "leaf", path: "/hcp-requests" },
      {
        type: "parent",
        key: "safety-report",
        label: "Safety Report",
        children: [
          { type: "leaf", path: "/safety/side-effects" },
          { type: "leaf", path: "/safety/quality-issues" },
          { type: "leaf", path: "/safety/medical-information" },
        ],
      },
      {
        type: "parent",
        key: "spaces-management",
        label: "Spaces",
        children: [
          { type: "leaf", path: "/spaces" },
          { type: "leaf", path: "/posts" },
        ],
      },
      { type: "leaf", path: "/ai-assistant" },
    ],
  },
  {
    title: "HCP Access",
    nodes: [
      { type: "leaf", path: "/hcp/overview" },
      { type: "leaf", path: "/hcp/medical-information" },
      { type: "leaf", path: "/hcp/journals" },
      { type: "leaf", path: "/hcp/premium-content" },
      { type: "leaf", path: "/hcp/spaces" },
      { type: "leaf", path: "/hcp/dexan-ai" },
      { type: "leaf", path: "/hcp/profile" },
    ],
  },
  {
    title: "Content Management",
    nodes: [
      {
        type: "parent",
        key: "admin-management",
        label: "Admin Management",
        children: [
          { type: "leaf", path: "/users" },
          { type: "leaf", path: "/roles" },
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
          { type: "leaf", path: "/news-categories" },
        ],
      },
      {
        type: "parent",
        key: "journals-management",
        label: "Journal Management",
        children: [
          { type: "leaf", path: "/journals" },
          { type: "leaf", path: "/journal-categories" },
        ],
      },
      { type: "leaf", path: "/premium-content" },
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
  const resource = resourceForPermission(route.permission);
  return (["create", "update", "delete"] as const).some((action) =>
    canAccess(`${resource}.${action}` as PermissionCode),
  );
}

function hasAnyManagementWrite(
  canAccess: (permission: PermissionCode) => boolean,
) {
  const resources = new Set(
    dashboardRouteItems
      .map((route) => resourceForPermission(route.permission))
      .filter((resource) => resource !== "dashboard"),
  );

  return [...resources].some((resource) =>
    (["create", "update", "delete"] as const).some((action) =>
      canAccess(`${resource}.${action}` as PermissionCode),
    ),
  );
}

export function visibleDashboardSidebarSections(
  canAccess: (permission: PermissionCode) => boolean,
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
          return hasAnyManagementWrite(canAccess) ? [node] : [];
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
          canAccess(route.permission) &&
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
) {
  for (const section of visibleDashboardSidebarSections(canAccess)) {
    for (const node of section.nodes) {
      const leaves = node.type === "leaf" ? [node] : node.children;
      for (const leaf of leaves) {
        const route = routeByPath.get(leaf.path);
        if (route && canAccess(route.permission)) return route.path;
      }
    }
  }

  return null;
}

export const dashboardRouteGroups = [
  "Admin Management",
  "HCP Access",
  "HCP Access Request",
  "Safety Report",
  "Spaces",
  "AI Assistant",
  "Product Management",
  "News & Insight Management",
  "Journal Management",
  "Premium Content Management",
] as const satisfies readonly DashboardRouteGroup[];
