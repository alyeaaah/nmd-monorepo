import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";

export const roleWithPermissionsInclude = {
  rolePermissions: true,
} satisfies Prisma.RoleInclude;

export const userAuthInclude = {
  roles: {
    include: {
      role: {
        include: roleWithPermissionsInclude,
      },
    },
  },
  staffProfile: true,
} satisfies Prisma.UserInclude;

export type PrismaTx = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends"
>;

export type RoleWithPermissions = Prisma.RoleGetPayload<{
  include: typeof roleWithPermissionsInclude;
}>;

export type UserWithAuth = Prisma.UserGetPayload<{
  include: typeof userAuthInclude;
}>;

export type StaffProfileModel = Prisma.StaffProfileGetPayload<object>;

export function rolePermissions(role: RoleWithPermissions) {
  return role.rolePermissions ?? [];
}

export function userRoles(user: UserWithAuth): RoleWithPermissions[] {
  const now = new Date();
  return user.roles
    .filter(
      (join) =>
        join.startedAt <= now && (!join.expiredAt || join.expiredAt > now),
    )
    .map((join) => join.role);
}

export function txOrPrisma(tx?: PrismaTx) {
  return tx ?? prisma;
}
