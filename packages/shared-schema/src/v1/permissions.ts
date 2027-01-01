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
  nmd_requests: {
    parentGroup: "administrator-dashboard",
    label: "NMD Access Request",
    grouping: "NMD Access Request",
    displayOrder: 40,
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
    actions: ["view", "create", "update", "delete", "publish", "upload", "generate"] as const,
  },
  media_assets: {
    parentGroup: "administrator-dashboard",
    label: "Editorial media library",
    grouping: "News & Insight",
    displayOrder: 125,
    actions: ["view", "update", "delete"] as const,
  },
  news_categories: {
    parentGroup: "administrator-dashboard",
    label: "Category",
    grouping: "News & Insight",
    displayOrder: 130,
    actions: ["view", "create", "update", "delete"] as const,
  },
  nmd_dashboard: {
    parentGroup: "nmd-dashboard",
    label: "Overview",
    grouping: "NMD Access",
    displayOrder: 180,
    actions: ["view"] as const,
  },
  nmd_profile: {
    parentGroup: "nmd-dashboard",
    label: "Profile",
    grouping: "NMD Access",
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
  nmd_requests: {
    ...permissionResources.nmd_requests,
    resource: "nmd_requests",
    codes: ["nmd_requests.view", "nmd_requests.update"],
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
    codes: ["news.view", "news.create", "news.update", "news.delete", "news.publish", "news.upload", "news.generate"],
  },
  media_assets: {
    ...permissionResources.media_assets,
    resource: "media_assets",
    codes: ["media_assets.view", "media_assets.update", "media_assets.delete"],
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
  nmd_dashboard: {
    ...permissionResources.nmd_dashboard,
    resource: "nmd_dashboard",
    codes: ["nmd_dashboard.view"],
  },
  nmd_profile: {
    ...permissionResources.nmd_profile,
    resource: "nmd_profile",
    codes: ["nmd_profile.view", "nmd_profile.update"],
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
  parentGroup: z.enum(["administrator-dashboard", "nmd-dashboard"]),
  label: z.string(),
  grouping: z.string(),
  displayOrder: z.number().int(),
  actions: z.array(z.enum(["view", "create", "update", "delete", "publish", "upload", "generate"])),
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
 * NMD content that requires an APPROVED professional-access request. An NMD
 * account whose profile is not verified (not submitted, pending, rejected)
 * keeps its role but these grants are withheld by the API, and the dashboard
 * shows "Professional verification required" instead of the page.
 * Eligible staff are unaffected.
 */
export const nmdVerificationGatedPermissions = [] as const satisfies readonly PermissionCode[];

/** Historical professional grants remain readable but cannot authorize or be assigned. */
export const retiredNmdRoleName = "nmd_access";
export const retiredNmdPermissionCodes = [
  "nmd_requests.view", "nmd_requests.update", "nmd_dashboard.view",
  "nmd_profile.view", "nmd_profile.update",
] as const satisfies readonly PermissionCode[];
export function isRetiredNmdPermission(code: string): boolean {
  return (retiredNmdPermissionCodes as readonly string[]).includes(code);
}
