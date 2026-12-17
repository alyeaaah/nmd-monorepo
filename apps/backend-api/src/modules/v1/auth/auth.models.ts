import {
  permissionCodeSchema,
  type AuthResponseDto,
  type AuthUserDto,
  type PermissionCode,
} from "@repo/shared-schema";
import type { UserWithAuth } from "../rbac/prisma-rbac";
import { userRoles } from "../rbac/prisma-rbac";

export type AuthUser = AuthUserDto;
export type AuthResponse = AuthResponseDto;
/** Service-level result: the token never leaves the API in a response body. */
export type AuthSession = AuthResponse & { token: string };

function authProvider(value: string): AuthUserDto["authProvider"] {
  return value === "google" ? "google" : "credentials";
}

function collectPermissions(user: UserWithAuth): PermissionCode[] {
  const grantedPermissions = new Set<PermissionCode>();
  const permissions = userRoles(user)
    ?.filter((role) => role.isActive)
    .flatMap(
      (role) =>
        role.rolePermissions?.map((grant) => grant.permissionCode) ?? [],
    );

  for (const permission of permissions ?? []) {
    const parsed = permissionCodeSchema.safeParse(permission);
    if (parsed.success) {
      grantedPermissions.add(parsed.data);
    }
  }

  return [...grantedPermissions]
    .filter((permission) => {
      const [resource, action] = permission.split(".");
      return (
        action === "view" ||
        grantedPermissions.has(`${resource}.view` as PermissionCode)
      );
    })
    .sort();
}

export function toAuthUser(
  user: UserWithAuth,
  permissions?: PermissionCode[],
  access?: {
    pendingVerificationPermissions: PermissionCode[];
    nmdVerificationStatus: AuthUserDto["nmdVerificationStatus"];
  },
): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl ?? null,
    authProvider: authProvider(user.authProvider),
    roles: userRoles(user).map((role) => role.name).sort(),
    permissions: permissions ?? collectPermissions(user),
    pendingVerificationPermissions: access?.pendingVerificationPermissions ?? [],
    nmdVerificationStatus: access?.nmdVerificationStatus ?? null,
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
  };
}
