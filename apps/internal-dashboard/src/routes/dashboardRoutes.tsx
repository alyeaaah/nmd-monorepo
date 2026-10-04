import React, { type ReactNode } from "react";
import {
  AppstoreOutlined,
  BookOutlined,
  DashboardOutlined,
  FileProtectOutlined,
  FolderOpenOutlined,
  MedicineBoxOutlined,
  ProductOutlined,
  ReadOutlined,
  RobotOutlined,
  SafetyCertificateOutlined,
  SolutionOutlined,
  TeamOutlined,
  UserSwitchOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import type { PermissionCode } from "@repo/shared-schema/v1/permissions";
import { BlankDashboardPage } from "../pages/BlankDashboardPage";
import { RoleCreatePage } from "../pages/roles/RoleCreatePage";
import { RoleEditPage } from "../pages/roles/RoleEditPage";
import { RoleListPage } from "../pages/roles/RoleListPage";
import { StaffCreatePage } from "../pages/staff/StaffCreatePage";
import { StaffEditPage } from "../pages/staff/StaffEditPage";
import { StaffListPage } from "../pages/staff/StaffListPage";
import { ProductListPage } from "../pages/products/ProductListPage";
import { ProductCreatePage } from "../pages/products/ProductCreatePage";
import { ProductEditPage } from "../pages/products/ProductEditPage";
import { NewsListPage } from "../pages/news/NewsListPage";
import { NewsCreatePage } from "../pages/news/NewsCreatePage";
import { NewsEditPage } from "../pages/news/NewsEditPage";
import { ProductCategoryListPage } from "../pages/product-categories/ProductCategoryListPage";
import { ProductCategoryCreatePage } from "../pages/product-categories/ProductCategoryCreatePage";
import { ProductCategoryEditPage } from "../pages/product-categories/ProductCategoryEditPage";
import { NewsCategoryListPage } from "../pages/news-categories/NewsCategoryListPage";
import { NewsCategoryCreatePage } from "../pages/news-categories/NewsCategoryCreatePage";
import { NewsCategoryEditPage } from "../pages/news-categories/NewsCategoryEditPage";
import { JournalListPage } from "../pages/journals/JournalListPage";
import { JournalCreatePage } from "../pages/journals/JournalCreatePage";
import { JournalEditPage } from "../pages/journals/JournalEditPage";
import { JournalCategoryListPage } from "../pages/journal-categories/JournalCategoryListPage";
import { JournalCategoryCreatePage } from "../pages/journal-categories/JournalCategoryCreatePage";
import { JournalCategoryEditPage } from "../pages/journal-categories/JournalCategoryEditPage";
import { SafetyReportDetailPage } from "../pages/safety/SafetyReportDetailPage";
import { SafetyReportEditPage } from "../pages/safety/SafetyReportEditPage";
import { SafetyReportListPage } from "../pages/safety/SafetyReportListPage";
import { SafetyMedicalInformationListPage } from "../pages/safety/SafetyMedicalInformationListPage";
import { SafetyMedicalInformationDetailPage } from "../pages/safety/SafetyMedicalInformationDetailPage";
import { dashboardChildRouteItems } from "./dashboardRouteRegistry";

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

export type DashboardRouteDefinition = {
  path: `/${string}`;
  label: string;
  title: string;
  permission: PermissionCode;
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
  title: "Admin Management" | "Content Management";
  nodes: SidebarNode[];
};

function blankPage(title: string, description?: string) {
  return <BlankDashboardPage title={title} description={description} />;
}

export const dashboardRoutes = [
  {
    path: "/overview",
    label: "Dashboard",
    title: "Dashboard",
    permission: "dashboard.view",
    icon: <DashboardOutlined />,
    group: "Admin Management",
    element: blankPage(
      "Dashboard",
      "A snapshot of operational activity will appear here.",
    ),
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
    path: "/hcp-requests",
    label: "HCP Access Request",
    title: "HCP Access Request",
    permission: "hcp_requests.view",
    icon: <SolutionOutlined />,
    group: "HCP Access Request",
    element: blankPage(
      "HCP Access Request",
      "Review healthcare professional access requests.",
    ),
  },
  {
    path: "/safety/side-effects",
    label: "Side Effect",
    title: "Side Effect Reports",
    permission: "safety_side_effects.view",
    icon: <WarningOutlined />,
    group: "Safety Report",
    element: <SafetyReportListPage type="side-effect" />,
  },
  {
    path: "/safety/quality-issues",
    label: "Quality Issue",
    title: "Quality Issue Reports",
    permission: "safety_quality_issues.view",
    icon: <SafetyCertificateOutlined />,
    group: "Safety Report",
    element: <SafetyReportListPage type="quality-issue" />,
  },
  {
    path: "/safety/medical-information",
    label: "Request Medical Information",
    title: "Medical Information Requests",
    permission: "safety_medical_information.view",
    icon: <MedicineBoxOutlined />,
    group: "Safety Report",
    element: <SafetyMedicalInformationListPage />,
  },
  {
    path: "/spaces",
    label: "Spaces",
    title: "Spaces",
    permission: "spaces.view",
    icon: <AppstoreOutlined />,
    group: "Spaces",
    element: blankPage(
      "Spaces",
      "Workspace and community management will appear here.",
    ),
  },
  {
    path: "/ai-assistant",
    label: "AI Assistant",
    title: "AI Assistant",
    permission: "ai_assistant.view",
    icon: <RobotOutlined />,
    group: "AI Assistant",
    element: blankPage(
      "AI Assistant",
      "Assistant configuration and review tools will appear here.",
    ),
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
    path: "/news-categories",
    label: "Category",
    title: "News & Insight Categories",
    permission: "news_categories.view",
    icon: <FolderOpenOutlined />,
    group: "News & Insight Management",
    element: <NewsCategoryListPage />,
  },
  {
    path: "/journals",
    label: "Journal",
    title: "Journals",
    permission: "journals.view",
    icon: <BookOutlined />,
    group: "Journal Management",
    element: <JournalListPage />,
  },
  {
    path: "/journal-categories",
    label: "Category",
    title: "Journal Categories",
    permission: "journal_categories.view",
    icon: <FolderOpenOutlined />,
    group: "Journal Management",
    element: <JournalCategoryListPage />,
  },
  {
    path: "/premium-content",
    label: "Premium Content",
    title: "Premium Content",
    permission: "premium_content.view",
    icon: <FileProtectOutlined />,
    group: "Premium Content Management",
    element: blankPage(
      "Premium Content",
      "Premium content management will appear here.",
    ),
  },
  {
    path: "/premium-content-categories",
    label: "Category",
    title: "Premium Content Categories",
    permission: "premium_content_categories.view",
    icon: <FolderOpenOutlined />,
    group: "Premium Content Management",
    element: blankPage(
      "Premium Content Categories",
      "Manage premium content categories.",
    ),
  },
] as const satisfies readonly DashboardRouteDefinition[];

const childRouteElements: Record<
  (typeof dashboardChildRouteItems)[number]["path"],
  ReactNode
> = {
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
  "/journals/create": <JournalCreatePage />,
  "/journals/:id/edit": <JournalEditPage />,
  "/journal-categories/create": <JournalCategoryCreatePage />,
  "/journal-categories/:id/edit": <JournalCategoryEditPage />,
  "/safety/side-effects/:id": <SafetyReportDetailPage />,
  "/safety/side-effects/:id/edit": <SafetyReportEditPage />,
  "/safety/quality-issues/:id": <SafetyReportDetailPage />,
  "/safety/quality-issues/:id/edit": <SafetyReportEditPage />,
  "/safety/medical-information/:id": <SafetyMedicalInformationDetailPage />,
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
    title: "Admin Management",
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
        ],
      },
      { type: "leaf", path: "/hcp-requests" },
      {
        type: "parent",
        key: "safety-report",
        label: "Safety Report",
        icon: routeByPath.get("/safety/side-effects")?.icon,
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
          { type: "leaf", path: "/news-categories" },
        ],
      },
      {
        type: "parent",
        key: "journals-management",
        label: "Journal Management",
        icon: routeByPath.get("/journals")?.icon,
        children: [
          { type: "leaf", path: "/journals" },
          { type: "leaf", path: "/journal-categories" },
        ],
      },
      {
        type: "parent",
        key: "premium-content-management",
        label: "Premium content Management",
        icon: routeByPath.get("/premium-content")?.icon,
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
