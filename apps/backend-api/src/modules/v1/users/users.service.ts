import { AppDataSource } from "../../../config/data-source";
import {
  StaffProfile,
  type StaffOnboardingState,
} from "../../../entities/StaffProfile";
import { User } from "../../../entities/User";
import type {
  PermissionCode,
  StaffListQuery,
  StaffProfileDto,
  StaffRoleOptionDto,
  StaffUserDto,
  UpdateStaffRequest,
} from "@repo/shared-schema";
import { permissionCodeSchema } from "@repo/shared-schema";
import type { AuthContext } from "../../../middlewares/require-auth";
import {
  ADMIN_ROLE_NAME,
  DEFAULT_ROLE_NAME,
  SUPER_ADMIN_ROLE_NAME,
} from "../roles/roles.service";
import { Role } from "../../../entities/Role";
import { Brackets, EntityManager, In, QueryFailedError } from "typeorm";

const userRepository = () => AppDataSource.getRepository(User);

export interface CreateUserInput {
  email: string;
  name: string;
  avatarUrl?: string;
  roles?: string[];
  phone?: string | null;
  staffStatus?: StaffUserDto["staffStatus"];
}

const staffStatusToProfileState = {
  Waiting: "waiting",
  Active: "active",
  Inactive: "inactive",
} as const satisfies Record<StaffUserDto["staffStatus"], StaffOnboardingState>;

export class UserServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

function isDuplicateUserError(err: unknown) {
  return (
    err instanceof QueryFailedError &&
    (err.driverError as { code?: string }).code === "23505"
  );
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

function canCoverRole(role: Role, actor: Pick<AuthContext, "permissions">) {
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

async function ensureEmailAvailable(
  manager: EntityManager,
  email: string,
  currentUserId?: string,
) {
  const existing = await manager
    .getRepository(User)
    .findOne({ where: { email } });
  if (existing && existing.id !== currentUserId) {
    throw new UserServiceError(409, "Email already registered");
  }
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
  async findPage(
    query: StaffListQuery,
  ): Promise<{ users: User[]; total: number }> {
    const baseQuery = userRepository()
      .createQueryBuilder("user")
      .innerJoinAndSelect("user.staffProfile", "staffProfile")
      .leftJoinAndSelect("user.roles", "role")
      .where("staffProfile.removedAt IS NULL");

    if (query.q) {
      baseQuery.andWhere(
        new Brackets((qb) => {
          qb.where("user.name ILIKE :q", { q: `%${query.q}%` }).orWhere(
            "user.email ILIKE :q",
            { q: `%${query.q}%` },
          );
        }),
      );
    }

    if (query.role) {
      baseQuery.andWhere(
        `EXISTS (
          SELECT 1
          FROM "user_roles" "filter_user_roles"
          INNER JOIN "roles" "filter_roles" ON "filter_roles"."id" = "filter_user_roles"."role_id"
          WHERE "filter_user_roles"."user_id" = "user"."id"
            AND "filter_roles"."name" = :role
        )`,
        { role: query.role },
      );
    }

    if (query.status === "Active") {
      baseQuery
        .andWhere("staffProfile.isEnabled = TRUE")
        .andWhere("staffProfile.onboardingState = 'active'");
    } else if (query.status === "Waiting") {
      baseQuery
        .andWhere("staffProfile.isEnabled = TRUE")
        .andWhere("staffProfile.onboardingState = 'waiting'");
    } else if (query.status === "Inactive") {
      baseQuery.andWhere(
        new Brackets((qb) => {
          qb.where("staffProfile.isEnabled = FALSE").orWhere(
            "staffProfile.onboardingState = 'inactive'",
          );
        }),
      );
    }

    const total = await baseQuery
      .clone()
      .select("user.id")
      .distinct(true)
      .getCount();
    const users = await baseQuery
      .orderBy("user.createdAt", "DESC")
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getMany();

    return { users, total };
  },

  findAll(): Promise<User[]> {
    return this.findPage({ page: 1, pageSize: 100 }).then(
      (result) => result.users,
    );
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

  async listAssignableRoleOptions(
    query: { q?: string; includeInactive?: boolean; pageSize: number },
    actor: Pick<AuthContext, "permissions">,
  ): Promise<StaffRoleOptionDto[]> {
    const roleQuery = AppDataSource.getRepository(Role)
      .createQueryBuilder("role")
      .leftJoinAndSelect("role.rolePermissions", "rolePermission")
      .orderBy("role.label", "ASC")
      .take(query.pageSize);

    if (!query.includeInactive) {
      roleQuery.andWhere("role.isActive = TRUE");
    }

    if (query.q) {
      roleQuery.andWhere(
        new Brackets((qb) => {
          qb.where("role.name ILIKE :q", { q: `%${query.q}%` }).orWhere(
            "role.label ILIKE :q",
            { q: `%${query.q}%` },
          );
        }),
      );
    }

    const roles = await roleQuery.getMany();
    return roles
      .filter((role) => canCoverRole(role, actor))
      .map((role) => ({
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
  ): Promise<User> {
    try {
      return await AppDataSource.transaction(async (manager) => {
        await ensureEmailAvailable(manager, input.email);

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
        const initialStatus = input.staffStatus ?? "Waiting";
        const initialState = staffStatusToProfileState[initialStatus];
        const profile = manager.getRepository(StaffProfile).create({
          userId: savedUser.id,
          phone: input.phone ?? null,
          isEnabled: initialStatus !== "Inactive",
          onboardingState: initialState satisfies StaffOnboardingState,
          invitedAt: new Date(),
          acceptedAt: initialStatus === "Active" ? new Date() : null,
          disabledAt: initialStatus === "Inactive" ? new Date() : null,
        });
        savedUser.staffProfile = await manager
          .getRepository(StaffProfile)
          .save(profile);
        return savedUser;
      });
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
    actor: Pick<AuthContext, "permissions" | "roleNames">,
  ): Promise<User> {
    try {
      return await AppDataSource.transaction(async (manager) => {
        const repo = manager.getRepository(User);
        const lockedUser = await repo.findOne({
          where: { id: userId },
          lock: { mode: "pessimistic_write" },
        });
        if (!lockedUser) throw new UserServiceError(404, "User not found");

        const user = await repo.findOneOrFail({
          where: { id: userId },
          relations: { roles: { rolePermissions: true }, staffProfile: true },
        });
        if (!user.staffProfile || user.staffProfile.removedAt) {
          throw new UserServiceError(404, "User not found");
        }

        if (input.email !== undefined) {
          await ensureEmailAvailable(manager, input.email, user.id);
          if (input.email !== user.email) {
            user.email = input.email;
            user.emailVerifiedAt = null;
            user.staffProfile.onboardingState = "waiting";
            user.staffProfile.acceptedAt = null;
            user.staffProfile.invitedAt =
              user.staffProfile.invitedAt ?? new Date();
          }
        }
        if (input.name !== undefined) user.name = input.name;
        if (input.phone !== undefined)
          user.staffProfile.phone = input.phone ?? null;
        if (input.staffStatus !== undefined) {
          const nextState = staffStatusToProfileState[input.staffStatus];
          user.staffProfile.onboardingState = nextState;
          user.staffProfile.isEnabled = input.staffStatus !== "Inactive";
          user.staffProfile.disabledAt =
            input.staffStatus === "Inactive"
              ? (user.staffProfile.disabledAt ?? new Date())
              : null;
          if (input.staffStatus === "Active") {
            user.staffProfile.acceptedAt =
              user.staffProfile.acceptedAt ?? new Date();
          }
        }

        if (input.roles !== undefined) {
          const roles = await loadAssignableRoles(manager, input.roles);
          const currentRoleNames = user.roles?.map((role) => role.name) ?? [];
          assertReservedRoleChangeAllowed(currentRoleNames, input.roles, actor);
          assertActorCanCoverGrants(user.roles ?? [], actor);
          assertActorCanCoverGrants(roles, actor);
          user.roles = roles;
        }

        await manager.getRepository(StaffProfile).save(user.staffProfile);
        return repo.save(user);
      });
    } catch (err) {
      if (isDuplicateUserError(err)) {
        throw new UserServiceError(409, "Email already registered");
      }
      throw err;
    }
  },

  async removeStaff(
    userId: string,
    reason: string | null | undefined,
    actor: Pick<AuthContext, "permissions" | "roleNames">,
  ): Promise<User> {
    return AppDataSource.transaction(async (manager) => {
      const repo = manager.getRepository(User);
      const lockedUser = await repo.findOne({
        where: { id: userId },
        lock: { mode: "pessimistic_write" },
      });
      if (!lockedUser) throw new UserServiceError(404, "User not found");

      const user = await repo.findOneOrFail({
        where: { id: userId },
        relations: { roles: { rolePermissions: true }, staffProfile: true },
      });
      if (!user.staffProfile || user.staffProfile.removedAt) {
        throw new UserServiceError(404, "User not found");
      }

      const currentRoleNames = user.roles?.map((role) => role.name) ?? [];
      assertReservedRoleChangeAllowed(currentRoleNames, [], actor);
      assertActorCanCoverGrants(user.roles ?? [], actor);

      const adminRole = user.roles?.find(
        (role) => role.name === ADMIN_ROLE_NAME,
      );
      if (adminRole) {
        const adminAssignments = await manager
          .getRepository(User)
          .createQueryBuilder("user")
          .innerJoin("user.roles", "role", "role.id = :roleId", {
            roleId: adminRole.id,
          })
          .innerJoin("user.staffProfile", "staffProfile")
          .where("staffProfile.removedAt IS NULL")
          .getCount();
        if (adminAssignments <= 1) {
          throw new UserServiceError(
            409,
            "At least one admin assignment must remain",
          );
        }
      }

      const superAdminRole = user.roles?.find(
        (role) => role.name === SUPER_ADMIN_ROLE_NAME,
      );
      if (superAdminRole) {
        const superAdminAssignments = await manager
          .getRepository(User)
          .createQueryBuilder("user")
          .innerJoin("user.roles", "role", "role.id = :roleId", {
            roleId: superAdminRole.id,
          })
          .innerJoin("user.staffProfile", "staffProfile")
          .where("staffProfile.removedAt IS NULL")
          .getCount();
        if (superAdminAssignments <= 1) {
          throw new UserServiceError(
            409,
            "At least one superadmin assignment must remain",
          );
        }
      }

      user.staffProfile.isEnabled = false;
      user.staffProfile.onboardingState = "inactive";
      user.staffProfile.disabledAt = user.staffProfile.disabledAt ?? new Date();
      user.staffProfile.removedAt = new Date();
      user.staffProfile.removalReason = reason ?? null;
      await manager.getRepository(StaffProfile).save(user.staffProfile);
      return user;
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
      if (!persistedUser.staffProfile || persistedUser.staffProfile.removedAt) {
        throw new UserServiceError(404, "User not found");
      }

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
