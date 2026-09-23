import type { User } from "../../../entities/User";
import type { AuthResponseDto, AuthUserDto } from "@repo/shared-schema";

export type AuthUser = AuthUserDto;
export type AuthResponse = AuthResponseDto;

export function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl ?? null,
    authProvider: user.authProvider,
    roles: user.roles?.map((role) => role.name).sort() ?? [],
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null
  };
}
