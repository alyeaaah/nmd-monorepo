import type { User } from "../../../entities/User";
import {
  permissionCodeSchema,
  type AuthResponseDto,
  type AuthUserDto,
  type PermissionCode,
} from "@repo/shared-schema";

export type AuthUser = AuthUserDto;
export type AuthResponse = AuthResponseDto;

function collectPermissions(user: User): PermissionCode[] {
  const grantedPermissions = new Set<PermissionCode>();
  const permissions = user.roles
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
  user: User,
  permissions?: PermissionCode[],
): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl ?? null,
    authProvider: user.authProvider,
    roles: user.roles?.map((role) => role.name).sort() ?? [],
    permissions: permissions ?? collectPermissions(user),
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
  };
}
