import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema } from "../common";

const permissionResources = {
  dashboard: {
    parentGroup: "administrator-dashboard",
    label: "Dashboard",
    grouping: "Dashboard",
    displayOrder: 10,
    actions: ["view"] as const,
  },
  cms_staff: {
    parentGroup: "administrator-dashboard",
    label: "CMS Staff",
    grouping: "Admin Management",
    displayOrder: 20,
    actions: ["view", "create", "update", "delete"] as const,
  },
  roles: {
    parentGroup: "administrator-dashboard",
    label: "Role Management",
    grouping: "Admin Management",
    displayOrder: 30,
    actions: ["view", "create", "update", "delete"] as const,
  },
  hcp_requests: {
    parentGroup: "administrator-dashboard",
    label: "HCP Access Request",
    grouping: "HCP Access Request",
    displayOrder: 40,
    actions: ["view", "update"] as const,
  },
  safety_side_effects: {
    parentGroup: "administrator-dashboard",
    label: "Side Effect",
    grouping: "Safety Report",
    displayOrder: 50,
    actions: ["view", "update"] as const,
  },
  safety_quality_issues: {
    parentGroup: "administrator-dashboard",
    label: "Quality Issue",
    grouping: "Safety Report",
    displayOrder: 60,
    actions: ["view", "update"] as const,
  },
  safety_medical_information: {
    parentGroup: "administrator-dashboard",
    label: "Request Medical Information",
    grouping: "Safety Report",
    displayOrder: 70,
    actions: ["view", "update"] as const,
  },
  spaces: {
    parentGroup: "hcp-dashboard",
    label: "Spaces",
    grouping: "Spaces",
    displayOrder: 80,
    actions: ["view", "update"] as const,
  },
  space_management: {
    parentGroup: "administrator-dashboard",
    label: "Space Management",
    grouping: "Spaces",
    displayOrder: 81,
    actions: ["view", "create", "update", "delete"] as const,
  },
  post_management: {
    parentGroup: "administrator-dashboard",
    label: "Post Management",
    grouping: "Spaces",
    displayOrder: 83,
    actions: ["view", "create", "update", "delete"] as const,
  },
  space_members: {
    parentGroup: "administrator-dashboard",
    label: "Space Members",
    grouping: "Spaces",
    displayOrder: 82,
    actions: ["view", "update"] as const,
  },
  ai_assistant: {
    parentGroup: "hcp-dashboard",
    label: "AI Assistant",
    grouping: "AI Assistant",
    displayOrder: 90,
    actions: ["view", "update"] as const,
  },
  products: {
    parentGroup: "administrator-dashboard",
    label: "Product",
    grouping: "Product Management",
    displayOrder: 100,
    actions: ["view", "create", "update", "delete"] as const,
  },
  product_categories: {
    parentGroup: "administrator-dashboard",
    label: "Category",
    grouping: "Product Management",
    displayOrder: 110,
    actions: ["view", "create", "update", "delete"] as const,
  },
  news: {
    parentGroup: "administrator-dashboard",
    label: "News & Insight",
    grouping: "News & Insight",
    displayOrder: 120,
    actions: ["view", "create", "update", "delete"] as const,
  },
  news_categories: {
    parentGroup: "administrator-dashboard",
    label: "Category",
    grouping: "News & Insight",
    displayOrder: 130,
    actions: ["view", "create", "update", "delete"] as const,
  },
  journals: {
    parentGroup: "administrator-dashboard",
    label: "Journal",
    grouping: "Journal Library",
    displayOrder: 140,
    actions: ["view", "create", "update", "delete"] as const,
  },
  journal_categories: {
    parentGroup: "administrator-dashboard",
    label: "Category",
    grouping: "Journal Library",
    displayOrder: 150,
    actions: ["view", "create", "update", "delete"] as const,
  },
  premium_content: {
    parentGroup: "administrator-dashboard",
    label: "Premium content",
    grouping: "Premium content",
    displayOrder: 160,
    actions: ["view", "create", "update", "delete"] as const,
  },
  premium_content_categories: {
    parentGroup: "administrator-dashboard",
    label: "Category",
    grouping: "Premium content",
    displayOrder: 170,
    actions: ["view", "create", "update", "delete"] as const,
  },
  hcp_dashboard: {
    parentGroup: "hcp-dashboard",
    label: "Overview",
    grouping: "HCP Access",
    displayOrder: 180,
    actions: ["view"] as const,
  },
  hcp_medical_information: {
    parentGroup: "hcp-dashboard",
    label: "Request medical information",
    grouping: "HCP Access",
    displayOrder: 185,
    actions: ["view"] as const,
  },
  hcp_journals: {
    parentGroup: "hcp-dashboard",
    label: "Journal library",
    grouping: "HCP Access",
    displayOrder: 190,
    actions: ["view"] as const,
  },
  hcp_premium_content: {
    parentGroup: "hcp-dashboard",
    label: "Premium content",
    grouping: "HCP Access",
    displayOrder: 200,
    actions: ["view"] as const,
  },
  hcp_profile: {
    parentGroup: "hcp-dashboard",
    label: "Profile",
    grouping: "HCP Access",
    displayOrder: 210,
    actions: ["view", "update"] as const,
  },
} as const;

type PermissionResource = keyof typeof permissionResources;

type PermissionAction<TResource extends PermissionResource> =
  (typeof permissionResources)[TResource]["actions"][number];

export type PermissionCode = {
  [
    TResource in PermissionResource
  ]: `${TResource}.${PermissionAction<TResource>}`;
}[PermissionResource];

type PermissionCatalogue = {
  [TResource in PermissionResource]: {
    resource: TResource;
    parentGroup: (typeof permissionResources)[TResource]["parentGroup"];
    label: (typeof permissionResources)[TResource]["label"];
    grouping: (typeof permissionResources)[TResource]["grouping"];
    displayOrder: (typeof permissionResources)[TResource]["displayOrder"];
    actions: (typeof permissionResources)[TResource]["actions"];
    codes: readonly `${TResource}.${PermissionAction<TResource>}`[];
  };
};

export const permissionCatalogue: PermissionCatalogue = {
  dashboard: {
    ...permissionResources.dashboard,
    resource: "dashboard",
    codes: ["dashboard.view"],
  },
  cms_staff: {
    ...permissionResources.cms_staff,
    resource: "cms_staff",
    codes: [
      "cms_staff.view",
      "cms_staff.create",
      "cms_staff.update",
      "cms_staff.delete",
    ],
  },
  roles: {
    ...permissionResources.roles,
    resource: "roles",
    codes: ["roles.view", "roles.create", "roles.update", "roles.delete"],
  },
  hcp_requests: {
    ...permissionResources.hcp_requests,
    resource: "hcp_requests",
    codes: ["hcp_requests.view", "hcp_requests.update"],
  },
  safety_side_effects: {
    ...permissionResources.safety_side_effects,
    resource: "safety_side_effects",
    codes: ["safety_side_effects.view", "safety_side_effects.update"],
  },
  safety_quality_issues: {
    ...permissionResources.safety_quality_issues,
    resource: "safety_quality_issues",
    codes: ["safety_quality_issues.view", "safety_quality_issues.update"],
  },
  safety_medical_information: {
    ...permissionResources.safety_medical_information,
    resource: "safety_medical_information",
    codes: [
      "safety_medical_information.view",
      "safety_medical_information.update",
    ],
  },
  spaces: {
    ...permissionResources.spaces,
    resource: "spaces",
    codes: ["spaces.view", "spaces.update"],
  },
  space_management: {
    ...permissionResources.space_management,
    resource: "space_management",
    codes: [
      "space_management.view",
      "space_management.create",
      "space_management.update",
      "space_management.delete",
    ],
  },
  post_management: {
    ...permissionResources.post_management,
    resource: "post_management",
    codes: [
      "post_management.view",
      "post_management.create",
      "post_management.update",
      "post_management.delete",
    ],
  },
  space_members: {
    ...permissionResources.space_members,
    resource: "space_members",
    codes: ["space_members.view", "space_members.update"],
  },
  ai_assistant: {
    ...permissionResources.ai_assistant,
    resource: "ai_assistant",
    codes: ["ai_assistant.view", "ai_assistant.update"],
  },
  products: {
    ...permissionResources.products,
    resource: "products",
    codes: [
      "products.view",
      "products.create",
      "products.update",
      "products.delete",
    ],
  },
  product_categories: {
    ...permissionResources.product_categories,
    resource: "product_categories",
    codes: [
      "product_categories.view",
      "product_categories.create",
      "product_categories.update",
      "product_categories.delete",
    ],
  },
  news: {
    ...permissionResources.news,
    resource: "news",
    codes: ["news.view", "news.create", "news.update", "news.delete"],
  },
  news_categories: {
    ...permissionResources.news_categories,
    resource: "news_categories",
    codes: [
      "news_categories.view",
      "news_categories.create",
      "news_categories.update",
      "news_categories.delete",
    ],
  },
  journals: {
    ...permissionResources.journals,
    resource: "journals",
    codes: [
      "journals.view",
      "journals.create",
      "journals.update",
      "journals.delete",
    ],
  },
  journal_categories: {
    ...permissionResources.journal_categories,
    resource: "journal_categories",
    codes: [
      "journal_categories.view",
      "journal_categories.create",
      "journal_categories.update",
      "journal_categories.delete",
    ],
  },
  premium_content: {
    ...permissionResources.premium_content,
    resource: "premium_content",
    codes: [
      "premium_content.view",
      "premium_content.create",
      "premium_content.update",
      "premium_content.delete",
    ],
  },
  premium_content_categories: {
    ...permissionResources.premium_content_categories,
    resource: "premium_content_categories",
    codes: [
      "premium_content_categories.view",
      "premium_content_categories.create",
      "premium_content_categories.update",
      "premium_content_categories.delete",
    ],
  },
  hcp_dashboard: {
    ...permissionResources.hcp_dashboard,
    resource: "hcp_dashboard",
    codes: ["hcp_dashboard.view"],
  },
  hcp_medical_information: {
    ...permissionResources.hcp_medical_information,
    resource: "hcp_medical_information",
    codes: ["hcp_medical_information.view"],
  },
  hcp_journals: {
    ...permissionResources.hcp_journals,
    resource: "hcp_journals",
    codes: ["hcp_journals.view"],
  },
  hcp_premium_content: {
    ...permissionResources.hcp_premium_content,
    resource: "hcp_premium_content",
    codes: ["hcp_premium_content.view"],
  },
  hcp_profile: {
    ...permissionResources.hcp_profile,
    resource: "hcp_profile",
    codes: ["hcp_profile.view", "hcp_profile.update"],
  },
};

export const permissionCodes = Object.values(permissionCatalogue).flatMap(
  (metadata) => metadata.codes,
) as PermissionCode[];

export const permissionCodeSchema = z.enum(
  permissionCodes as [PermissionCode, ...PermissionCode[]],
);

export const permissionCatalogueItemSchema = z.object({
  resource: z.string(),
  parentGroup: z.enum(["administrator-dashboard", "hcp-dashboard"]),
  label: z.string(),
  grouping: z.string(),
  displayOrder: z.number().int(),
  actions: z.array(z.enum(["view", "create", "update", "delete"])),
  codes: z.array(permissionCodeSchema),
});

export const permissionsApi = makeApi([
  {
    method: "get",
    path: "/api/v1/permissions",
    alias: "listPermissions",
    response: dataResponseSchema(z.array(permissionCatalogueItemSchema)),
  },
]);

export const permissionAssignmentSchema = z
  .array(permissionCodeSchema)
  .default([])
  .superRefine((permissions, ctx) => {
    const permissionSet = new Set(permissions);

    for (const permission of permissionSet) {
      const [resource, action] = permission.split(".") as [
        PermissionResource,
        string,
      ];
      if (
        action !== "view" &&
        !permissionSet.has(`${resource}.view` as PermissionCode)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Permission ${permission} requires ${resource}.view`,
        });
      }
    }
  })
  .transform(
    (permissions) => [...new Set(permissions)].sort() as PermissionCode[],
  );

export type PermissionCatalogueItem = z.infer<
  typeof permissionCatalogueItemSchema
>;

/**
 * HCP content that requires an APPROVED professional-access request. An HCP
 * account whose profile is not verified (not submitted, pending, rejected)
 * keeps its role but these grants are withheld by the API, and the dashboard
 * shows "Professional verification required" instead of the page.
 * Eligible staff are unaffected.
 */
export const hcpVerificationGatedPermissions = [
  "hcp_journals.view",
  "hcp_premium_content.view",
  "spaces.view",
  "spaces.update",
  // Dexan AI (QA TC-DEXAN-02); the admin AI Assistant page uses ai_assistant.update.
  "ai_assistant.view",
] as const satisfies readonly PermissionCode[];
