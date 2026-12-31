import {
  type AuthResponseDto,
  type AuthUserDto,
  type PermissionCode,
} from "@repo/shared-schema";
import type { UserWithAuth } from "../rbac/prisma-rbac";

export type AuthUser = AuthUserDto;
export type AuthResponse = AuthResponseDto;
/** Service-level result: the token never leaves the API in a response body. */
export type AuthSession = AuthResponse & { token: string };

function authProvider(value: string): AuthUserDto["authProvider"] {
  return value === "google" ? "google" : "credentials";
}

export function toAuthUser(
  user: UserWithAuth,
  permissions: PermissionCode[],
  access: {
    roleNames: string[];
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
    roles: access.roleNames,
    permissions,
    pendingVerificationPermissions: access.pendingVerificationPermissions,
    nmdVerificationStatus: access.nmdVerificationStatus,
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
    publicAccountStatus: user.publicAccountStatus,
  };
}
