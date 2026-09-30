import { AppDataSource } from "../../../config/data-source";
import {
  StaffProfile,
  type StaffOnboardingState,
} from "../../../entities/StaffProfile";
import { User } from "../../../entities/User";
import type {
  PermissionCode,
  StaffProfileDto,
  StaffUserDto,
} from "@repo/shared-schema";
import { permissionCodeSchema } from "@repo/shared-schema";
import type { AuthContext } from "../../../middlewares/require-auth";
import {
  ADMIN_ROLE_NAME,
  DEFAULT_ROLE_NAME,
  SUPER_ADMIN_ROLE_NAME,
} from "../roles/roles.service";
import { Role } from "../../../entities/Role";
import { EntityManager, In } from "typeorm";

const userRepository = () => AppDataSource.getRepository(User);

export interface CreateUserInput {
  email: string;
  name: string;
  avatarUrl?: string;
  roles?: string[];
  phone?: string | null;
}

export class UserServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

function isAdminActor(actor: Pick<AuthContext, "roleNames">) {
  return (
    actor.roleNames.includes(ADMIN_ROLE_NAME) ||
    actor.roleNames.includes(SUPER_ADMIN_ROLE_NAME)
  );
}

function effectiveRolePermissions(roles: Role[]): PermissionCode[] {
  const permissions = new Set<PermissionCode>();

  for (const role of roles.filter((item) => item.isActive)) {
    for (const grant of role.rolePermissions ?? []) {
      const parsed = permissionCodeSchema.safeParse(grant.permissionCode);
      if (parsed.success) permissions.add(parsed.data);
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
  roleSet: Role[],
  actor: Pick<AuthContext, "permissions">,
) {
  const actorPermissions = new Set(actor.permissions);
  const rolePermissions = effectiveRolePermissions(roleSet);

  if (
    !rolePermissions.every((permission) => actorPermissions.has(permission))
  ) {
    throw new UserServiceError(
      403,
      "Cannot assign or replace roles outside your effective grants",
    );
  }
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

async function loadAssignableRoles(
  manager: EntityManager,
  roleNames: string[],
) {
  const uniqueRoleNames = [...new Set(roleNames)];
  const roles = await manager.getRepository(Role).find({
    where: { name: In(uniqueRoleNames) },
    relations: { rolePermissions: true },
  });

  if (roles.length !== uniqueRoleNames.length) {
    throw new UserServiceError(400, "One or more roles do not exist");
  }

  if (roles.some((role) => !role.isActive)) {
    throw new UserServiceError(400, "One or more roles are inactive");
  }

  return roles;
}

export function staffStatus(
  profile: StaffProfile,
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

function toStaffProfileDto(profile: StaffProfile): StaffProfileDto {
  return {
    id: profile.id,
    userId: profile.userId,
    phone: profile.phone ?? null,
    isEnabled: profile.isEnabled,
    onboardingState: profile.onboardingState,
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

export function toUserDto(user: User): StaffUserDto {
  if (!user.staffProfile) {
    throw new UserServiceError(
      500,
      "Staff profile is required for staff responses",
    );
  }

  const roles = user.roles ?? [];
  const staffProfile = toStaffProfileDto(user.staffProfile);

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl ?? null,
    authProvider: user.authProvider,
    roles: roles.map((role) => role.name).sort(),
    roleLabels: roles.map((role) => role.label).sort(),
    phone: staffProfile.phone,
    staffStatus: staffProfile.staffStatus,
    staffProfile,
    scopeSummary: {
      type: "all",
      spaceScopeIds: [],
    },
    mfa: {
      required: false,
      enrolled: false,
      verifiedAt: null,
    },
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export const usersService = {
  findAll(): Promise<User[]> {
    return userRepository()
      .createQueryBuilder("user")
      .innerJoinAndSelect("user.staffProfile", "staffProfile")
      .leftJoinAndSelect("user.roles", "role")
      .where("staffProfile.removedAt IS NULL")
      .orderBy("user.createdAt", "DESC")
      .getMany();
  },

  findById(id: string): Promise<User | null> {
    return userRepository()
      .createQueryBuilder("user")
      .innerJoinAndSelect("user.staffProfile", "staffProfile")
      .leftJoinAndSelect("user.roles", "role")
      .where("user.id = :id", { id })
      .andWhere("staffProfile.removedAt IS NULL")
      .getOne();
  },

  findByEmail(email: string): Promise<User | null> {
    return userRepository().findOne({
      where: { email },
      relations: { roles: true, staffProfile: true },
    });
  },

  async create(
    input: CreateUserInput,
    actor: Pick<AuthContext, "permissions" | "roleNames">,
  ): Promise<User> {
    return AppDataSource.transaction(async (manager) => {
      const adminRole = await manager.getRepository(Role).findOne({
        where: { name: ADMIN_ROLE_NAME },
        lock: { mode: "pessimistic_write" },
      });
      if (!adminRole)
        throw new UserServiceError(400, "One or more roles do not exist");

      const roleNames = input.roles ?? [DEFAULT_ROLE_NAME];
      const roles = await loadAssignableRoles(manager, roleNames);

      assertReservedRoleChangeAllowed([], roleNames, actor);
      assertActorCanCoverGrants(roles, actor);

      const user = manager.getRepository(User).create({
        email: input.email,
        name: input.name,
        avatarUrl: input.avatarUrl,
        roles,
      });
      const savedUser = await manager.getRepository(User).save(user);
      const profile = manager.getRepository(StaffProfile).create({
        userId: savedUser.id,
        phone: input.phone ?? null,
        isEnabled: true,
        onboardingState: "waiting" satisfies StaffOnboardingState,
        invitedAt: new Date(),
      });
      savedUser.staffProfile = await manager
        .getRepository(StaffProfile)
        .save(profile);
      return savedUser;
    });
  },

  async setRoles(
    user: User,
    roleNames: string[],
    actor: Pick<AuthContext, "permissions" | "roleNames">,
  ): Promise<User> {
    return AppDataSource.transaction(async (manager) => {
      const adminRole = await manager.getRepository(Role).findOne({
        where: { name: ADMIN_ROLE_NAME },
        lock: { mode: "pessimistic_write" },
      });
      if (!adminRole)
        throw new UserServiceError(400, "One or more roles do not exist");

      const uniqueRoleNames = [...new Set(roleNames)];
      const roles = await loadAssignableRoles(manager, uniqueRoleNames);

      const lockedUser = await manager.getRepository(User).findOne({
        where: { id: user.id },
        lock: { mode: "pessimistic_write" },
      });
      if (!lockedUser) throw new UserServiceError(404, "User not found");
      const persistedUser = await manager.getRepository(User).findOneOrFail({
        where: { id: user.id },
        relations: { roles: { rolePermissions: true }, staffProfile: true },
      });

      const currentlyAdmin =
        persistedUser.roles?.some((role) => role.name === ADMIN_ROLE_NAME) ??
        false;
      const remainsAdmin = uniqueRoleNames.includes(ADMIN_ROLE_NAME);
      const currentRoleNames =
        persistedUser.roles?.map((role) => role.name) ?? [];
      assertReservedRoleChangeAllowed(currentRoleNames, uniqueRoleNames, actor);
      assertActorCanCoverGrants(persistedUser.roles ?? [], actor);
      assertActorCanCoverGrants(roles, actor);

      if (currentlyAdmin && !remainsAdmin) {
        const adminAssignments = await manager
          .getRepository(User)
          .createQueryBuilder("user")
          .innerJoin("user.roles", "role", "role.id = :roleId", {
            roleId: adminRole.id,
          })
          .getCount();

        if (adminAssignments <= 1) {
          throw new UserServiceError(
            409,
            "At least one admin assignment must remain",
          );
        }
      }

      const currentSuperAdminRole = persistedUser.roles?.find(
        (role) => role.name === SUPER_ADMIN_ROLE_NAME,
      );
      if (
        currentSuperAdminRole &&
        !uniqueRoleNames.includes(SUPER_ADMIN_ROLE_NAME)
      ) {
        const superAdminAssignments = await manager
          .getRepository(User)
          .createQueryBuilder("user")
          .innerJoin("user.roles", "role", "role.id = :roleId", {
            roleId: currentSuperAdminRole.id,
          })
          .getCount();

        if (superAdminAssignments <= 1) {
          throw new UserServiceError(
            409,
            "At least one superadmin assignment must remain",
          );
        }
      }

      persistedUser.roles = roles;
      return manager.getRepository(User).save(persistedUser);
    });
  },
};
