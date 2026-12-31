import { runInTransaction } from "../../../config/transaction";
import crypto from "node:crypto";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import type {
  PermissionCode,
  StaffInvitationResponseDto,
  StaffListQuery,
  StaffProfileDto,
  StaffRoleOptionDto,
  StaffUserDto,
  UpdateStaffRequest,
} from "@repo/shared-schema";
import { permissionCodeSchema, isRetiredNmdPermission, retiredNmdRoleName } from "@repo/shared-schema";
import type { AuthContext } from "../../../middlewares/require-auth";
import { env } from "../../../config/env";
import { sendStaffInvitationEmail } from "../notifications/email.service";
import {
  ADMIN_ROLE_NAME,
  SUPER_ADMIN_ROLE_NAME,
} from "../roles/roles.service";
import {
  roleWithPermissionsInclude,
  userAuthInclude,
  userRoles,
  type PrismaTx,
  type RoleWithPermissions,
  type UserProfileModel,
  type UserWithAuth,
} from "../rbac/prisma-rbac";

export interface CreateUserInput {
  email: string;
  name: string;
  avatarUrl?: string;
  roles?: string[];
  phone?: string | null;
  staffStatus?: StaffUserDto["staffStatus"];
}

type StaffOnboardingState = "waiting" | "active" | "inactive";

const staffStatusToProfileState = {
  Waiting: "waiting",
  Active: "active",
  Inactive: "inactive",
} as const satisfies Record<StaffUserDto["staffStatus"], StaffOnboardingState>;

const STAFF_INVITATION_TTL_MS = 1000 * 60 * 60 * 24 * 7;

export class UserServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

function authProvider(value: string): StaffUserDto["authProvider"] {
  return value === "google" ? "google" : "credentials";
}

function isDuplicateUserError(err: unknown) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

function hashOpaqueToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * The invite token travels ONLY by email (QA #35): the API response never
 * contains it, in any environment. Delivery happens after the transaction
 * commits so a rolled-back invite never sends a working link.
 */
/** Role(s) named in the invitation: "Admin", or "Admin & Content Editor". */
function invitationRoleLabel(user: UserWithAuth) {
  return userRoles(user)
    .filter(role => role.name !== retiredNmdRoleName)
    .map((role) => role.label)
    .join(" & ");
}

async function deliverStaffInvitation(input: {
  email: string;
  name: string;
  roleLabel: string;
  token: string;
  expiresAt: Date;
}): Promise<StaffInvitationResponseDto> {
  const acceptUrl = new URL("/auth/accept-invitation", env.PUBLIC_SITE_URL);
  acceptUrl.searchParams.set("token", input.token);
  // Shown read-only on the set-password page (the token alone proves access).
  acceptUrl.searchParams.set("email", input.email);
  try {
    await sendStaffInvitationEmail({
      to: input.email,
      name: input.name,
      roleLabel: input.roleLabel,
      acceptUrl: acceptUrl.toString(),
      expiresAt: input.expiresAt,
    });
    return {
      message: `Invitation sent to ${input.email}.`,
      expiresAt: input.expiresAt.toISOString(),
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        message: "staff invitation email failed",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return {
      message:
        "Invitation created, but the email could not be sent. Check the SMTP configuration, then use Resend invitation.",
      expiresAt: input.expiresAt.toISOString(),
    };
  }
}

function clearStaffInvitationData() {
  return {
    invitationTokenHash: null,
    invitationExpiresAt: null,
    invitationConsumedAt: null,
  };
}

function issueStaffInvitationData() {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + STAFF_INVITATION_TTL_MS);
  return {
    token,
    expiresAt,
    data: {
      invitedAt: new Date(),
      invitationTokenHash: hashOpaqueToken(token),
      invitationExpiresAt: expiresAt,
      invitationConsumedAt: null,
    },
  };
}

function isAdminActor(actor: Pick<AuthContext, "roleNames">) {
  return (
    actor.roleNames.includes(ADMIN_ROLE_NAME) ||
    actor.roleNames.includes(SUPER_ADMIN_ROLE_NAME)
  );
}

function effectiveRolePermissions(roles: RoleWithPermissions[]): PermissionCode[] {
  const permissions = new Set<PermissionCode>();

  for (const role of roles.filter((item) => item.isActive && item.name !== retiredNmdRoleName)) {
    for (const grant of role.rolePermissions ?? []) {
      const parsed = permissionCodeSchema.safeParse(grant.permissionCode);
      if (parsed.success && !isRetiredNmdPermission(parsed.data)) permissions.add(parsed.data);
    }
  }

  return [...permissions]
    .filter((permission) => {
      const [resource, action] = permission.split(".");
      return (
        action === "view" ||
        permissions.has(`${resource}.view` as PermissionCode)
      );
    })
    .sort();
}

function assertActorCanCoverGrants(
  roleSet: RoleWithPermissions[],
  actor: Pick<AuthContext, "permissions">,
) {
  const actorPermissions = new Set(actor.permissions);
  const rolePermissions = effectiveRolePermissions(roleSet);

  if (!rolePermissions.every((permission) => actorPermissions.has(permission))) {
    throw new UserServiceError(
      403,
      "Cannot assign or replace roles outside your effective grants",
    );
  }
}

function canCoverRole(role: RoleWithPermissions, actor: Pick<AuthContext, "permissions">) {
  const actorPermissions = new Set(actor.permissions);
  return effectiveRolePermissions([role]).every((permission) =>
    actorPermissions.has(permission),
  );
}

function assertReservedRoleChangeAllowed(
  currentRoleNames: string[],
  nextRoleNames: string[],
  actor: Pick<AuthContext, "roleNames">,
) {
  const currentlyAdmin = currentRoleNames.includes(ADMIN_ROLE_NAME);
  const remainsAdmin = nextRoleNames.includes(ADMIN_ROLE_NAME);

  if (currentlyAdmin !== remainsAdmin && !isAdminActor(actor)) {
    throw new UserServiceError(
      403,
      "Only existing admins or superadmins can change the admin role",
    );
  }

  const currentlySuperAdmin = currentRoleNames.includes(SUPER_ADMIN_ROLE_NAME);
  const remainsSuperAdmin = nextRoleNames.includes(SUPER_ADMIN_ROLE_NAME);
  if (
    currentlySuperAdmin !== remainsSuperAdmin &&
    !actor.roleNames.includes(SUPER_ADMIN_ROLE_NAME)
  ) {
    throw new UserServiceError(
      403,
      "Only existing superadmins can change the superadmin role",
    );
  }
}

async function loadAssignableRoles(tx: PrismaTx, roleNames: string[]) {
  const uniqueRoleNames = [...new Set(roleNames)];
  if (uniqueRoleNames.includes(retiredNmdRoleName)) {
    throw new UserServiceError(400, "Professional access roles are retired");
  }
  const roles = await tx.role.findMany({
    where: { name: { in: uniqueRoleNames } },
    include: roleWithPermissionsInclude,
  });

  if (roles.length !== uniqueRoleNames.length) {
    throw new UserServiceError(400, "One or more roles do not exist");
  }

  if (roles.some((role) => !role.isActive)) {
    throw new UserServiceError(400, "One or more roles are inactive");
  }

  return roles;
}

async function ensureEmailAvailable(
  tx: PrismaTx,
  email: string,
  currentUserId?: string,
) {
  const existing = await tx.user.findUnique({ where: { email } });
  if (existing && existing.id !== currentUserId) {
    throw new UserServiceError(409, "Email already registered");
  }
}

function isEligibleStaffProfile(profile?: UserProfileModel | null) {
  return (
    !!profile &&
    profile.hasStaffProfile &&
    profile.isEnabled === true &&
    profile.onboardingState === "active" &&
    !profile.removedAt
  );
}

async function lockReservedRoleRows(tx: PrismaTx) {
  await tx.$queryRaw`
    SELECT "id"
    FROM "roles"
    WHERE "name" IN (${ADMIN_ROLE_NAME}, ${SUPER_ADMIN_ROLE_NAME})
    ORDER BY "name" ASC
    FOR UPDATE
  `;
}

async function countEligibleStaffAssignments(tx: PrismaTx, roleName: string) {
  const rows = await tx.$queryRaw<{ count: bigint }[]>`
    SELECT COUNT(*)::bigint AS count
    FROM "users" u
    JOIN "user_roles" ur ON ur."user_id" = u."id"
    JOIN "roles" r ON r."id" = ur."role_id"
    JOIN "user_profiles" sp ON sp."user_id" = u."id"
    WHERE r."name" = ${roleName}
      AND ur."started_at" <= CURRENT_TIMESTAMP
      AND (ur."expired_at" IS NULL OR ur."expired_at" > CURRENT_TIMESTAMP)
      AND sp."has_staff_profile" = TRUE
      AND sp."is_enabled" = TRUE
      AND sp."onboarding_state" = 'active'
      AND sp."removed_at" IS NULL
  `;
  return Number(rows[0]?.count ?? 0n);
}

async function assertReservedEligibilityRemains(
  tx: PrismaTx,
  currentRoles: RoleWithPermissions[],
  currentEligible: boolean,
  nextRoleNames: string[],
  nextProfile: UserProfileModel | { isEnabled: boolean; onboardingState: string; removedAt: Date | null },
) {
  const checks = [
    { roleName: ADMIN_ROLE_NAME, label: "admin" },
    { roleName: SUPER_ADMIN_ROLE_NAME, label: "superadmin" },
  ];
  const currentRoleNames = new Set(currentRoles.map((role) => role.name));
  const nextEligible = isEligibleStaffProfile(nextProfile as UserProfileModel);

  for (const check of checks) {
    if (
      currentEligible &&
      currentRoleNames.has(check.roleName) &&
      (!nextRoleNames.includes(check.roleName) || !nextEligible)
    ) {
      const eligibleAssignments = await countEligibleStaffAssignments(
        tx,
        check.roleName,
      );
      if (eligibleAssignments <= 1) {
        throw new UserServiceError(
          409,
          `At least one eligible ${check.label} must remain`,
        );
      }
    }
  }
}

function assertNotSelfEligibilityMutation(
  userId: string,
  actor: Pick<AuthContext, "user">,
) {
  if (actor.user.id === userId) {
    throw new UserServiceError(
      409,
      "You cannot change your own staff access eligibility",
    );
  }
}

export function staffStatus(
  profile: UserProfileModel,
): StaffUserDto["staffStatus"] {
  if (
    !profile.isEnabled ||
    profile.onboardingState === "inactive" ||
    profile.removedAt
  ) {
    return "Inactive";
  }
  return profile.onboardingState === "active" ? "Active" : "Waiting";
}

function toStaffProfileDto(profile: UserProfileModel): StaffProfileDto {
  return {
    id: profile.id,
    userId: profile.userId,
    phone: profile.phone ?? null,
    isEnabled: profile.isEnabled === true,
    onboardingState: profile.onboardingState as StaffOnboardingState,
    staffStatus: staffStatus(profile),
    invitedAt: profile.invitedAt?.toISOString() ?? null,
    acceptedAt: profile.acceptedAt?.toISOString() ?? null,
    disabledAt: profile.disabledAt?.toISOString() ?? null,
    removedAt: profile.removedAt?.toISOString() ?? null,
    removalReason: profile.removalReason ?? null,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}

export function toUserDto(user: UserWithAuth): StaffUserDto {
  if (!user.profile?.hasStaffProfile) {
    throw new UserServiceError(
      500,
      "Staff profile is required for staff responses",
    );
  }

  const roles = userRoles(user).filter(role => role.name !== retiredNmdRoleName);
  const staffProfile = toStaffProfileDto(user.profile);

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl ?? null,
    authProvider: authProvider(user.authProvider),
    roles: roles.map((role) => role.name).sort(),
    roleLabels: roles.map((role) => role.label).sort(),
    phone: staffProfile.phone,
    staffStatus: staffProfile.staffStatus,
    staffProfile,
    mfa: { required: false, enrolled: false, verifiedAt: null },
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

async function loadStaffUser(tx: PrismaTx, id: string) {
  return tx.user.findFirst({
    where: {
      id,
      profile: { is: { hasStaffProfile: true, removedAt: null } },
    },
    include: userAuthInclude,
  });
}

async function replaceUserRoles(tx: PrismaTx, userId: string, roles: RoleWithPermissions[]) {
  await tx.userRole.deleteMany({ where: { userId, role: { name: { not: retiredNmdRoleName } } } });
  if (roles.length > 0) {
    await tx.userRole.createMany({
      data: roles.map((role) => ({ userId, roleId: role.id })),
      skipDuplicates: true,
    });
  }
}

export const usersService = {
  async findPage(
    query: StaffListQuery,
  ): Promise<{ users: UserWithAuth[]; total: number }> {
    const where: Prisma.UserWhereInput = {
      profile: {
        is: {
          hasStaffProfile: true,
          removedAt: null,
          ...(query.status === "Active"
            ? { isEnabled: true, onboardingState: "active" }
            : {}),
          ...(query.status === "Waiting"
            ? { isEnabled: true, onboardingState: "waiting" }
            : {}),
          ...(query.status === "Inactive"
            ? { OR: [{ isEnabled: false }, { onboardingState: "inactive" }] }
            : {}),
        },
      },
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: "insensitive" } },
              { email: { contains: query.q, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(query.role
        ? { roles: { some: { role: { name: query.role } } } }
        : {}),
    };

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        include: userAuthInclude,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.user.count({ where }),
    ]);

    return { users, total };
  },

  findAll(): Promise<UserWithAuth[]> {
    return this.findPage({ page: 1, pageSize: 100 }).then((result) => result.users);
  },

  findById(id: string): Promise<UserWithAuth | null> {
    return loadStaffUser(prisma, id);
  },

  findByEmail(email: string): Promise<UserWithAuth | null> {
    return prisma.user.findUnique({ where: { email }, include: userAuthInclude });
  },

  async listAssignableRoleOptions(
    query: { q?: string; includeInactive?: boolean; pageSize: number },
    actor: Pick<AuthContext, "permissions">,
  ): Promise<StaffRoleOptionDto[]> {
    const roles = await prisma.role.findMany({
      where: {
        name: { not: retiredNmdRoleName },
        ...(!query.includeInactive ? { isActive: true } : {}),
        ...(query.q
          ? {
              OR: [
                { name: { contains: query.q, mode: "insensitive" } },
                { label: { contains: query.q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: roleWithPermissionsInclude,
      orderBy: { label: "asc" },
      take: query.pageSize,
    });

    return roles.filter((role) => canCoverRole(role, actor)).map((role) => ({
      id: role.id,
      name: role.name,
      label: role.label,
      isActive: role.isActive,
      isSystem: role.isSystem,
    }));
  },

  async create(
    input: CreateUserInput,
    actor: Pick<AuthContext, "permissions" | "roleNames">,
  ): Promise<UserWithAuth> {
    if (input.staffStatus === "Active") {
      throw new UserServiceError(
        409,
        "New staff start as Waiting and become Active by accepting their invitation.",
      );
    }
    let pendingInvitation: { token: string; expiresAt: Date } | null = null;
    try {
      const created = await runInTransaction(
        async (tx) => {
          await ensureEmailAvailable(tx, input.email);
          await lockReservedRoleRows(tx);

          const roleNames = input.roles ?? [];
          if (roleNames.length === 0) throw new UserServiceError(400, "Select at least one staff role");
          const roles = await loadAssignableRoles(tx, roleNames);
          assertReservedRoleChangeAllowed([], roleNames, actor);
          assertActorCanCoverGrants(roles, actor);

          const initialStatus = input.staffStatus ?? "Waiting";
          const initialState = staffStatusToProfileState[initialStatus];
          const invitation =
            initialStatus === "Waiting" ? issueStaffInvitationData() : null;
          const now = new Date();
          const user = await tx.user.create({
            data: {
              email: input.email,
              name: input.name,
              avatarUrl: input.avatarUrl,
              roles: {
                create: roles.map((role) => ({ roleId: role.id })),
              },
              profile: {
                create: {
                  hasStaffProfile: true,
                  phone: input.phone ?? null,
                  isEnabled: initialStatus !== "Inactive",
                  onboardingState: initialState,
                  invitedAt: invitation?.data.invitedAt ?? now,
                  acceptedAt: initialStatus === "Active" ? now : null,
                  disabledAt: initialStatus === "Inactive" ? now : null,
                  ...(invitation?.data ?? {}),
                },
              },
            },
            include: userAuthInclude,
          });
          pendingInvitation = invitation
            ? { token: invitation.token, expiresAt: invitation.expiresAt }
            : null;
          return user;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      const invite = pendingInvitation as { token: string; expiresAt: Date } | null;
      if (invite) {
        await deliverStaffInvitation({
          email: created.email,
          name: created.name,
          roleLabel: invitationRoleLabel(created),
          token: invite.token,
          expiresAt: invite.expiresAt,
        });
      }
      return created;
    } catch (err) {
      if (isDuplicateUserError(err)) {
        throw new UserServiceError(409, "Email already registered");
      }
      throw err;
    }
  },

  async updateStaff(
    userId: string,
    input: UpdateStaffRequest,
    actor: Pick<AuthContext, "permissions" | "roleNames" | "user">,
  ): Promise<UserWithAuth> {
    let reissued: { token: string; expiresAt: Date } | null = null;
    const reissue = () => {
      const invitation = issueStaffInvitationData();
      reissued = { token: invitation.token, expiresAt: invitation.expiresAt };
      return invitation.data;
    };
    try {
      const updated = await runInTransaction(
        async (tx) => {
          await lockReservedRoleRows(tx);
          await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
          const user = await loadStaffUser(tx, userId);
          if (!user?.profile?.hasStaffProfile) throw new UserServiceError(404, "User not found");

          const originalRoles = userRoles(user);
          const wasEligibleStaff = isEligibleStaffProfile(user.profile);
          const changesEligibility =
            input.roles !== undefined || input.staffStatus !== undefined;
          if (changesEligibility) assertNotSelfEligibilityMutation(userId, actor);

          const userData: Prisma.UserUpdateInput = {};
          let profileData: Prisma.UserProfileUpdateInput = {};
          if (input.email !== undefined) {
            await ensureEmailAvailable(tx, input.email, user.id);
            if (input.email !== user.email) {
              userData.email = input.email;
              userData.emailVerifiedAt = null;
              profileData = {
                ...profileData,
                onboardingState: "waiting",
                isEnabled: true,
                acceptedAt: null,
                ...reissue(),
              };
            }
          }
          if (input.name !== undefined) userData.name = input.name;
          if (input.phone !== undefined) profileData.phone = input.phone ?? null;
          if (input.staffStatus !== undefined) {
            const nextState = staffStatusToProfileState[input.staffStatus];
            profileData.onboardingState = nextState;
            profileData.isEnabled = input.staffStatus !== "Inactive";
            profileData.disabledAt =
              input.staffStatus === "Inactive"
                ? (user.profile.disabledAt ?? new Date())
                : null;
            if (input.staffStatus === "Waiting") {
              profileData.acceptedAt = null;
              profileData = { ...profileData, ...reissue() };
            }
            if (input.staffStatus === "Active" && !user.profile.acceptedAt) {
              // QA #40: Active means "accepted the invitation"; an admin can't skip it.
              throw new UserServiceError(
                409,
                "This staff member has not accepted the invitation yet. They become Active when they accept it.",
              );
            }
            if (input.staffStatus === "Active") {
              profileData.acceptedAt = user.profile.acceptedAt ?? new Date();
              profileData = { ...profileData, ...clearStaffInvitationData() };
            }
            if (input.staffStatus === "Inactive") {
              profileData = { ...profileData, ...clearStaffInvitationData() };
            }
          }

          let nextRoles = originalRoles;
          if (input.roles !== undefined) {
            nextRoles = await loadAssignableRoles(tx, input.roles);
            const currentRoleNames = originalRoles.map((role) => role.name);
            assertReservedRoleChangeAllowed(currentRoleNames, input.roles, actor);
            assertActorCanCoverGrants(originalRoles, actor);
            assertActorCanCoverGrants(nextRoles, actor);
          }

          const nextProfile = { ...user.profile, ...profileData } as UserProfileModel;
          await assertReservedEligibilityRemains(
            tx,
            originalRoles,
            wasEligibleStaff,
            nextRoles.map((role) => role.name),
            nextProfile,
          );

          if (Object.keys(userData).length > 0) {
            await tx.user.update({ where: { id: userId }, data: userData });
          }
          if (Object.keys(profileData).length > 0) {
            await tx.userProfile.update({
              where: { userId },
              data: profileData,
            });
          }
          if (input.roles !== undefined) await replaceUserRoles(tx, userId, nextRoles);
          return tx.user.findUniqueOrThrow({ where: { id: userId }, include: userAuthInclude });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      const invite = reissued as { token: string; expiresAt: Date } | null;
      if (invite) {
        await deliverStaffInvitation({
          email: updated.email,
          name: updated.name,
          roleLabel: invitationRoleLabel(updated),
          token: invite.token,
          expiresAt: invite.expiresAt,
        });
      }
      return updated;
    } catch (err) {
      if (isDuplicateUserError(err)) {
        throw new UserServiceError(409, "Email already registered");
      }
      throw err;
    }
  },

  async retryStaffInvitation(userId: string): Promise<StaffInvitationResponseDto> {
    return runInTransaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
        const user = await loadStaffUser(tx, userId);
        if (!user?.profile?.hasStaffProfile) throw new UserServiceError(404, "User not found");
        if (!user.profile.isEnabled) {
          throw new UserServiceError(409, "Inactive staff cannot be invited");
        }
        if (user.profile.onboardingState !== "waiting") {
          throw new UserServiceError(
            409,
            "Only waiting staff can receive an onboarding invitation",
          );
        }

        const invitation = issueStaffInvitationData();
        await tx.userProfile.update({
          where: { userId },
          data: invitation.data,
        });
        return {
          email: user.email,
          name: user.name,
          roleLabel: invitationRoleLabel(user),
          token: invitation.token,
          expiresAt: invitation.expiresAt,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    ).then((invite) => deliverStaffInvitation(invite));
  },

  async removeStaff(
    userId: string,
    reason: string | null | undefined,
    actor: Pick<AuthContext, "permissions" | "roleNames" | "user">,
  ): Promise<UserWithAuth> {
    return runInTransaction(
      async (tx) => {
        await lockReservedRoleRows(tx);
        await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
        const user = await loadStaffUser(tx, userId);
        if (!user?.profile?.hasStaffProfile) throw new UserServiceError(404, "User not found");

        assertNotSelfEligibilityMutation(userId, actor);
        const currentRoles = userRoles(user);
        const currentRoleNames = currentRoles.map((role) => role.name);
        assertReservedRoleChangeAllowed(currentRoleNames, [], actor);
        assertActorCanCoverGrants(currentRoles, actor);

        const nextProfile = {
          ...user.profile,
          isEnabled: false,
          onboardingState: "inactive",
          disabledAt: user.profile.disabledAt ?? new Date(),
          removedAt: new Date(),
          removalReason: reason ?? null,
        } as UserProfileModel;
        await assertReservedEligibilityRemains(
          tx,
          currentRoles,
          isEligibleStaffProfile(user.profile),
          currentRoleNames,
          nextProfile,
        );
        await tx.userProfile.update({
          where: { userId },
          data: {
            isEnabled: false,
            onboardingState: "inactive",
            disabledAt: nextProfile.disabledAt,
            removedAt: nextProfile.removedAt,
            removalReason: nextProfile.removalReason,
            ...clearStaffInvitationData(),
          },
        });
        // End every live session of the removed staff member immediately.
        await tx.user.update({
          where: { id: userId },
          data: { tokenVersion: { increment: 1 } },
        });
        return tx.user.findUniqueOrThrow({ where: { id: userId }, include: userAuthInclude });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  async hardDelete(
    userId: string,
    actor: Pick<AuthContext, "roleNames" | "user">,
  ): Promise<{ id: string; deleted: true }> {
    if (!actor.roleNames.includes(SUPER_ADMIN_ROLE_NAME)) {
      throw new UserServiceError(403, "Only superadmins can hard delete users");
    }
    if (actor.user.id === userId) {
      throw new UserServiceError(409, "You cannot hard delete your own account");
    }

    return runInTransaction(
      async (tx) => {
        await lockReservedRoleRows(tx);
        await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;

        const user = await tx.user.findUnique({
          where: { id: userId },
          include: userAuthInclude,
        });
        if (!user) throw new UserServiceError(404, "User not found");

        const roles = userRoles(user);
        if (
          isEligibleStaffProfile(user.profile) &&
          roles.some((role) => role.name === SUPER_ADMIN_ROLE_NAME)
        ) {
          const eligibleSuperadmins = await countEligibleStaffAssignments(
            tx,
            SUPER_ADMIN_ROLE_NAME,
          );
          if (eligibleSuperadmins <= 1) {
            throw new UserServiceError(
              409,
              "At least one eligible superadmin must remain",
            );
          }
        }

        await tx.user.delete({ where: { id: userId } });
        return { id: userId, deleted: true as const };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  async setRoles(
    user: UserWithAuth,
    roleNames: string[],
    actor: Pick<AuthContext, "permissions" | "roleNames" | "user">,
  ): Promise<UserWithAuth> {
    return runInTransaction(
      async (tx) => {
        await lockReservedRoleRows(tx);
        await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${user.id} FOR UPDATE`;
        const persistedUser = await loadStaffUser(tx, user.id);
        if (!persistedUser?.profile?.hasStaffProfile) throw new UserServiceError(404, "User not found");

        assertNotSelfEligibilityMutation(persistedUser.id, actor);
        const uniqueRoleNames = [...new Set(roleNames)];
        const roles = await loadAssignableRoles(tx, uniqueRoleNames);
        const currentRoles = userRoles(persistedUser);
        const currentRoleNames = currentRoles.map((role) => role.name);
        assertReservedRoleChangeAllowed(currentRoleNames, uniqueRoleNames, actor);
        assertActorCanCoverGrants(currentRoles, actor);
        assertActorCanCoverGrants(roles, actor);
        await assertReservedEligibilityRemains(
          tx,
          currentRoles,
          isEligibleStaffProfile(persistedUser.profile),
          uniqueRoleNames,
          persistedUser.profile,
        );
        await replaceUserRoles(tx, persistedUser.id, roles);
        return tx.user.findUniqueOrThrow({
          where: { id: persistedUser.id },
          include: userAuthInclude,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },
};
