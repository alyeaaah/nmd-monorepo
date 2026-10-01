import { z } from "zod";
import {
  createRoleRequestSchema,
  permissionAssignmentSchema,
  roleNameSchema,
  updateRoleRequestSchema
} from "@repo/shared-schema";

export const roleFormSchema = z.object({
  label: z.string().trim().min(1, "Role Name is required.").max(128),
  description: z.string().trim().max(512, "Short Description must be 512 characters or fewer."),
  isActive: z.boolean(),
  permissions: permissionAssignmentSchema
});

export type RoleFormValues = z.infer<typeof roleFormSchema>;

export const defaultRoleFormValues: RoleFormValues = {
  label: "",
  description: "",
  isActive: true,
  permissions: []
};

export function roleNameFromLabel(label: string) {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_")
    .slice(0, 64);

  if (!slug) return "";
  return /^[a-z]/.test(slug) ? slug : `role_${slug}`.slice(0, 64);
}

export function normalizeRoleDescription(description: string) {
  const trimmed = description.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function toCreateRoleRequest(values: RoleFormValues) {
  const payload = {
    name: roleNameFromLabel(values.label),
    label: values.label,
    description: normalizeRoleDescription(values.description),
    isActive: values.isActive,
    permissions: values.permissions
  };

  return createRoleRequestSchema.parse(payload);
}

export function toUpdateRoleRequest(values: RoleFormValues) {
  const payload = {
    label: values.label,
    description: normalizeRoleDescription(values.description),
    isActive: values.isActive,
    permissions: values.permissions
  };

  return updateRoleRequestSchema.parse(payload);
}

export function isValidGeneratedRoleName(label: string) {
  return roleNameSchema.safeParse(roleNameFromLabel(label)).success;
}
