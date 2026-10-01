import type { PermissionCode } from "@repo/shared-schema/v1/permissions";

export type ResourcePermissionMetadata = {
  resource: string;
  codes: PermissionCode[];
};

export function uniqueSortedPermissionCodes(codes: Iterable<PermissionCode>) {
  return [...new Set(codes)].sort() as PermissionCode[];
}

export function togglePermissionCode(
  currentPermissions: PermissionCode[],
  resource: ResourcePermissionMetadata,
  code: PermissionCode,
  checked: boolean
) {
  const next = new Set(currentPermissions);
  const [resourceName, action] = code.split(".");

  if (checked) {
    next.add(code);
    if (action !== "view") {
      next.add(`${resourceName}.view` as PermissionCode);
    }
  } else {
    next.delete(code);
    if (action === "view") {
      resource.codes.forEach((permission) => next.delete(permission));
    }
  }

  return uniqueSortedPermissionCodes(next);
}

export function toggleAllResourcePermissions(
  currentPermissions: PermissionCode[],
  grantableCodes: PermissionCode[],
  checked: boolean
) {
  const next = new Set(currentPermissions);

  if (checked) {
    grantableCodes.forEach((code) => next.add(code));
  } else {
    grantableCodes.forEach((code) => next.delete(code));
  }

  return uniqueSortedPermissionCodes(next);
}

export function resourcePermissionState(
  currentPermissions: PermissionCode[],
  grantableCodes: PermissionCode[]
) {
  const selected = new Set(currentPermissions);
  const selectedGrantableCount = grantableCodes.filter((code) => selected.has(code)).length;

  return {
    checked: grantableCodes.length > 0 && selectedGrantableCount === grantableCodes.length,
    indeterminate:
      selectedGrantableCount > 0 && selectedGrantableCount < grantableCodes.length
  };
}
