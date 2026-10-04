import type { PermissionCode } from "@repo/shared-schema/v1/permissions";

export type DashboardRouteGroup =
  | "Admin Management"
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
};

export type SidebarParent = {
  type: "parent";
  key: string;
  label: string;
  children: SidebarLeaf[];
};

export type SidebarNode = SidebarLeaf | SidebarParent;

export type SidebarSection = {
  title: "Admin Management" | "Content Management";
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
    label: "Spaces",
    title: "Spaces",
    permission: "spaces.view",
    group: "Spaces",
  },
  {
    path: "/ai-assistant",
    label: "AI Assistant",
    title: "AI Assistant",
    permission: "ai_assistant.view",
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
    title: "Premium Content",
    permission: "premium_content.view",
    group: "Premium Content Management",
  },
  {
    path: "/premium-content-categories",
    label: "Category",
    title: "Premium Content Categories",
    permission: "premium_content_categories.view",
    group: "Premium Content Management",
  },
] as const satisfies readonly DashboardRouteItem[];

export const dashboardChildRouteItems = [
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
      {
        type: "parent",
        key: "admin-management",
        label: "Admin Management",
        children: [
          { type: "leaf", path: "/users" },
          { type: "leaf", path: "/roles" },
        ],
      },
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
      { type: "leaf", path: "/spaces" },
      { type: "leaf", path: "/ai-assistant" },
    ],
  },
  {
    title: "Content Management",
    nodes: [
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
      {
        type: "parent",
        key: "premium-content-management",
        label: "Premium content Management",
        children: [
          { type: "leaf", path: "/premium-content" },
          { type: "leaf", path: "/premium-content-categories" },
        ],
      },
    ],
  },
];

export function visibleDashboardSidebarSections(
  canAccess: (permission: PermissionCode) => boolean,
): SidebarSection[] {
  return dashboardSidebarSections.flatMap((section) => {
    const nodes = section.nodes.flatMap((node): SidebarNode[] => {
      if (node.type === "leaf") {
        const route = routeByPath.get(node.path);
        return route && canAccess(route.permission) ? [node] : [];
      }

      const children = node.children.filter((child) => {
        const route = routeByPath.get(child.path);
        return route && canAccess(route.permission);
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
  "HCP Access Request",
  "Safety Report",
  "Spaces",
  "AI Assistant",
  "Product Management",
  "News & Insight Management",
  "Journal Management",
  "Premium Content Management",
] as const satisfies readonly DashboardRouteGroup[];
