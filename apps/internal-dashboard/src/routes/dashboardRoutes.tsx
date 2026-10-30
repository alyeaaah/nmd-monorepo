import { HcpPremiumContentDetailPage } from "../pages/premium-contents/HcpPremiumContentDetailPage";
import React, { type ReactNode } from "react";
import {
  AppstoreOutlined,
  BookOutlined,
  DashboardOutlined,
  FileProtectOutlined,
  FileTextOutlined,
  FolderOpenOutlined,
  MedicineBoxOutlined,
  ProfileOutlined,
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
import { PremiumContentListPage } from "../pages/premium-contents/PremiumContentListPage";
import { PremiumContentCreatePage } from "../pages/premium-contents/PremiumContentCreatePage";
import { PremiumContentEditPage } from "../pages/premium-contents/PremiumContentEditPage";
import { HcpPremiumContentPage } from "../pages/premium-contents/HcpPremiumContentPage";
import { HcpOverviewPage } from "../pages/hcp-overview/HcpOverviewPage";
import { HcpMedicalInformationListPage } from "../pages/hcp-medical-information/HcpMedicalInformationListPage";
import { HcpMedicalInformationDetailPage } from "../pages/hcp-medical-information/HcpMedicalInformationDetailPage";
import { HcpDexanAiPage } from "../pages/hcp-dexan-ai/HcpDexanAiPage";
import { HcpProfilePage } from "../pages/hcp-profile/HcpProfilePage";
import { HcpJournalLibraryPage } from "../pages/hcp-journals/HcpJournalLibraryPage";
import { HcpJournalDetailPage } from "../pages/hcp-journals/HcpJournalDetailPage";
import { HcpRequestListPage } from "../pages/hcp-requests/HcpRequestListPage";
import { HcpRequestDetailPage } from "../pages/hcp-requests/HcpRequestDetailPage";
import { HcpSpaceDetailPage } from "../pages/hcp-spaces/HcpSpaceDetailPage";
import { HcpSpacesPage } from "../pages/hcp-spaces/HcpSpacesPage";
import { PostManagementPage } from "../pages/posts/PostManagementPage";
import { SpaceListPage } from "../pages/spaces/SpaceListPage";
import { SpaceFormPage } from "../pages/spaces/SpaceFormPage";
import { SpaceDetailPage } from "../pages/spaces/SpaceDetailPage";
import { SpaceRequestDetailPage } from "../pages/spaces/SpaceRequestDetailPage";
import { dashboardChildRouteItems } from "./dashboardRouteRegistry";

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
  title: "Admin Management" | "Content Management" | "HCP Access";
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
    path: "/hcp/overview",
    label: "Overview",
    title: "HCP Overview",
    permission: "hcp_dashboard.view",
    icon: <SolutionOutlined />,
    group: "HCP Access",
    element: <HcpOverviewPage />,
  },
  {
    path: "/hcp/medical-information",
    label: "Request Medical Information",
    title: "Request Medical Information",
    permission: "hcp_medical_information.view",
    icon: <FileTextOutlined />,
    group: "HCP Access",
    element: <HcpMedicalInformationListPage />,
  },
  {
    path: "/hcp/journals",
    label: "Journal library",
    title: "HCP Journal Library",
    permission: "hcp_journals.view",
    icon: <BookOutlined />,
    group: "HCP Access",
    element: <HcpJournalLibraryPage />,
  },
  {
    path: "/hcp/premium-content",
    label: "Premium content",
    title: "HCP Premium Content",
    permission: "hcp_premium_content.view",
    icon: <FileProtectOutlined />,
    group: "HCP Access",
    element: <HcpPremiumContentPage />,
  },
  {
    path: "/hcp/spaces",
    label: "Spaces",
    title: "HCP Spaces",
    permission: "spaces.view",
    icon: <AppstoreOutlined />,
    group: "HCP Access",
    element: <HcpSpacesPage />,
  },
  {
    path: "/hcp/dexan-ai",
    label: "Dexan AI",
    title: "Dexan AI",
    permission: "ai_assistant.view",
    icon: <RobotOutlined />,
    group: "HCP Access",
    element: <HcpDexanAiPage />,
  },
  {
    path: "/hcp/profile",
    label: "Profile",
    title: "HCP Profile",
    permission: "hcp_profile.view",
    icon: <ProfileOutlined />,
    group: "HCP Access",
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
    path: "/hcp-requests",
    label: "HCP Access Request",
    title: "HCP Access Request",
    permission: "hcp_requests.view",
    icon: <SolutionOutlined />,
    group: "HCP Access Request",
    element: <HcpRequestListPage />,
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
    label: "Space Management",
    title: "Space Management",
    permission: "space_management.view",
    icon: <AppstoreOutlined />,
    group: "Spaces",
    element: <SpaceListPage />,
  },
  {
    path: "/posts",
    label: "Post Management",
    title: "Post Management",
    permission: "post_management.view",
    icon: <ReadOutlined />,
    group: "Spaces",
    element: <PostManagementPage />,
  },
  {
    path: "/ai-assistant",
    label: "AI Assistant",
    title: "AI Assistant",
    permission: "ai_assistant.update", // admin settings page; HCP Dexan AI uses ai_assistant.view (QA #47)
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
    title: "Premium Content Management",
    permission: "premium_content.view",
    icon: <FileProtectOutlined />,
    group: "Premium Content Management",
    element: <PremiumContentListPage />,
  },
] as const satisfies readonly DashboardRouteDefinition[];

const childRouteElements: Record<
  (typeof dashboardChildRouteItems)[number]["path"],
  ReactNode
> = {
  "/spaces/create": <SpaceFormPage mode="create" />,
  "/spaces/:id/edit": <SpaceFormPage mode="edit" />,
  "/spaces/:id/requests/:membershipId": <SpaceRequestDetailPage />,
  "/spaces/:id": <SpaceDetailPage />,
  "/hcp-requests/:id": <HcpRequestDetailPage />,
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
  "/hcp/premium-content/:id": <HcpPremiumContentDetailPage />,
  "/hcp/medical-information/:id": <HcpMedicalInformationDetailPage />,
  "/hcp/journals/:id": <HcpJournalDetailPage />,
  "/hcp/spaces/:id": <HcpSpaceDetailPage />,
  "/journal-categories/create": <JournalCategoryCreatePage />,
  "/journal-categories/:id/edit": <JournalCategoryEditPage />,
  "/premium-content/create": <PremiumContentCreatePage />,
  "/premium-content/:id/edit": <PremiumContentEditPage />,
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
      {
        type: "parent",
        key: "spaces-management",
        label: "Spaces",
        icon: routeByPath.get("/spaces")?.icon,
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
      { type: "leaf", path: "/premium-content" },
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
  const resource = resourceForPermission(route.permission);
  return (["create", "update", "delete"] as const).some((action) =>
    canAccess(`${resource}.${action}` as PermissionCode),
  );
}

function hasAnyManagementWrite(
  canAccess: (permission: PermissionCode) => boolean,
) {
  const resources = new Set(
    dashboardRoutes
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
