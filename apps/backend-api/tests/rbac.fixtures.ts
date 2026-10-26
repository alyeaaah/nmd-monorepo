import { randomUUID } from "node:crypto";
import { signSession } from "../src/modules/v1/auth/session";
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
  options: { hcpVerified?: boolean } = {},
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
          ...(options.hcpVerified
            ? {
                hasHcpProfile: true,
                verificationStatus: "verified",
                submittedAt: new Date(),
                verifiedAt: new Date(),
              }
            : {}),
        },
      },
    },
  });
  return { user, token: signSession(user) };
}
