import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema } from "../common";

const permissionResources = {
  dashboard: {
    label: "Dashboard",
    grouping: "Dashboard",
    displayOrder: 10,
    actions: ["view"] as const
  },
  cms_staff: {
    label: "CMS Staff",
    grouping: "Admin Management",
    displayOrder: 20,
    actions: ["view", "create", "update", "delete"] as const
  },
  roles: {
    label: "Role Management",
    grouping: "Admin Management",
    displayOrder: 30,
    actions: ["view", "create", "update", "delete"] as const
  },
  hcp_requests: {
    label: "HCP Access Request",
    grouping: "HCP Access Request",
    displayOrder: 40,
    actions: ["view", "update"] as const
  },
  safety_side_effects: {
    label: "Side Effect",
    grouping: "Safety Report",
    displayOrder: 50,
    actions: ["view", "update"] as const
  },
  safety_quality_issues: {
    label: "Quality Issue",
    grouping: "Safety Report",
    displayOrder: 60,
    actions: ["view", "update"] as const
  },
  safety_medical_information: {
    label: "Request Medical Information",
    grouping: "Safety Report",
    displayOrder: 70,
    actions: ["view", "update"] as const
  },
  spaces: {
    label: "Spaces",
    grouping: "Spaces",
    displayOrder: 80,
    actions: ["view", "update"] as const
  },
  ai_assistant: {
    label: "AI Assistant",
    grouping: "AI Assistant",
    displayOrder: 90,
    actions: ["view", "update"] as const
  },
  products: {
    label: "Product",
    grouping: "Product Management",
    displayOrder: 100,
    actions: ["view", "create", "update", "delete"] as const
  },
  product_categories: {
    label: "Category",
    grouping: "Product Management",
    displayOrder: 110,
    actions: ["view", "create", "update", "delete"] as const
  },
  news: {
    label: "News & Insight",
    grouping: "News & Insight",
    displayOrder: 120,
    actions: ["view", "create", "update", "delete"] as const
  },
  news_categories: {
    label: "Category",
    grouping: "News & Insight",
    displayOrder: 130,
    actions: ["view", "create", "update", "delete"] as const
  },
  journals: {
    label: "Journal",
    grouping: "Journal Library",
    displayOrder: 140,
    actions: ["view", "create", "update", "delete"] as const
  },
  journal_categories: {
    label: "Category",
    grouping: "Journal Library",
    displayOrder: 150,
    actions: ["view", "create", "update", "delete"] as const
  },
  premium_content: {
    label: "Premium content",
    grouping: "Premium content",
    displayOrder: 160,
    actions: ["view", "create", "update", "delete"] as const
  },
  premium_content_categories: {
    label: "Category",
    grouping: "Premium content",
    displayOrder: 170,
    actions: ["view", "create", "update", "delete"] as const
  }
} as const;

type PermissionResource = keyof typeof permissionResources;

type PermissionAction<TResource extends PermissionResource> =
  (typeof permissionResources)[TResource]["actions"][number];

export type PermissionCode = {
  [TResource in PermissionResource]: `${TResource}.${PermissionAction<TResource>}`;
}[PermissionResource];

type PermissionCatalogue = {
  [TResource in PermissionResource]: {
    resource: TResource;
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
    codes: ["dashboard.view"]
  },
  cms_staff: {
    ...permissionResources.cms_staff,
    resource: "cms_staff",
    codes: ["cms_staff.view", "cms_staff.create", "cms_staff.update", "cms_staff.delete"]
  },
  roles: {
    ...permissionResources.roles,
    resource: "roles",
    codes: ["roles.view", "roles.create", "roles.update", "roles.delete"]
  },
  hcp_requests: {
    ...permissionResources.hcp_requests,
    resource: "hcp_requests",
    codes: ["hcp_requests.view", "hcp_requests.update"]
  },
  safety_side_effects: {
    ...permissionResources.safety_side_effects,
    resource: "safety_side_effects",
    codes: ["safety_side_effects.view", "safety_side_effects.update"]
  },
  safety_quality_issues: {
    ...permissionResources.safety_quality_issues,
    resource: "safety_quality_issues",
    codes: ["safety_quality_issues.view", "safety_quality_issues.update"]
  },
  safety_medical_information: {
    ...permissionResources.safety_medical_information,
    resource: "safety_medical_information",
    codes: ["safety_medical_information.view", "safety_medical_information.update"]
  },
  spaces: {
    ...permissionResources.spaces,
    resource: "spaces",
    codes: ["spaces.view", "spaces.update"]
  },
  ai_assistant: {
    ...permissionResources.ai_assistant,
    resource: "ai_assistant",
    codes: ["ai_assistant.view", "ai_assistant.update"]
  },
  products: {
    ...permissionResources.products,
    resource: "products",
    codes: ["products.view", "products.create", "products.update", "products.delete"]
  },
  product_categories: {
    ...permissionResources.product_categories,
    resource: "product_categories",
    codes: [
      "product_categories.view",
      "product_categories.create",
      "product_categories.update",
      "product_categories.delete"
    ]
  },
  news: {
    ...permissionResources.news,
    resource: "news",
    codes: [
      "news.view",
      "news.create",
      "news.update",
      "news.delete"
    ]
  },
  news_categories: {
    ...permissionResources.news_categories,
    resource: "news_categories",
    codes: [
      "news_categories.view",
      "news_categories.create",
      "news_categories.update",
      "news_categories.delete"
    ]
  },
  journals: {
    ...permissionResources.journals,
    resource: "journals",
    codes: ["journals.view", "journals.create", "journals.update", "journals.delete"]
  },
  journal_categories: {
    ...permissionResources.journal_categories,
    resource: "journal_categories",
    codes: [
      "journal_categories.view",
      "journal_categories.create",
      "journal_categories.update",
      "journal_categories.delete"
    ]
  },
  premium_content: {
    ...permissionResources.premium_content,
    resource: "premium_content",
    codes: [
      "premium_content.view",
      "premium_content.create",
      "premium_content.update",
      "premium_content.delete"
    ]
  },
  premium_content_categories: {
    ...permissionResources.premium_content_categories,
    resource: "premium_content_categories",
    codes: [
      "premium_content_categories.view",
      "premium_content_categories.create",
      "premium_content_categories.update",
      "premium_content_categories.delete"
    ]
  }
};

export const permissionCodes = Object.values(permissionCatalogue).flatMap(
  (metadata) => metadata.codes
) as PermissionCode[];

export const permissionCodeSchema = z.enum(
  permissionCodes as [PermissionCode, ...PermissionCode[]]
);

export const permissionCatalogueItemSchema = z.object({
  resource: z.string(),
  label: z.string(),
  grouping: z.string(),
  displayOrder: z.number().int(),
  actions: z.array(z.enum(["view", "create", "update", "delete"])),
  codes: z.array(permissionCodeSchema)
});

export const permissionsApi = makeApi([
  {
    method: "get",
    path: "/api/v1/permissions",
    alias: "listPermissions",
    response: dataResponseSchema(z.array(permissionCatalogueItemSchema))
  }
]);

export const permissionAssignmentSchema = z
  .array(permissionCodeSchema)
  .default([])
  .superRefine((permissions, ctx) => {
    const permissionSet = new Set(permissions);

    for (const permission of permissionSet) {
      const [resource, action] = permission.split(".") as [PermissionResource, string];
      if (action !== "view" && !permissionSet.has(`${resource}.view` as PermissionCode)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Permission ${permission} requires ${resource}.view`
        });
      }
    }
  })
  .transform((permissions) => [...new Set(permissions)].sort() as PermissionCode[]);

export type PermissionCatalogueItem = z.infer<typeof permissionCatalogueItemSchema>;
