import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import type { Role } from "../src/generated/prisma/client";
import type { PermissionCode } from "@repo/shared-schema";

export type StaffOnboardingState = "waiting" | "active" | "inactive";

export async function fixtureRole(
  name: string,
  grants: PermissionCode[],
  isActive = true,
) {
  return prisma.role.create({
    data: {
      name,
      label: name,
      isActive,
      isSystem: false,
      rolePermissions: {
        create: grants.map((permissionCode) => ({ permissionCode })),
      },
    },
  });
}

export async function fixtureUser(
  roles: Role[],
  staffState: StaffOnboardingState = "active",
) {
  const id = randomUUID();
  const user = await prisma.user.create({
    data: {
      email: `${id}@example.invalid`,
      name: `Fixture ${id.slice(0, 8)}`,
      authProvider: "credentials",
      roles: {
        create: roles.map((role) => ({ roleId: role.id })),
      },
      profile: {
        create: {
          hasStaffProfile: true,
          isEnabled: staffState !== "inactive",
          onboardingState: staffState,
          invitedAt: new Date(),
          acceptedAt: staffState === "active" ? new Date() : null,
          disabledAt: staffState === "inactive" ? new Date() : null,
        },
      },
    },
  });
  return { user, token: jwt.sign({}, env.JWT_SECRET, { subject: user.id }) };
}
