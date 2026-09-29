import { ILike, In, QueryFailedError } from "typeorm";
import { AppDataSource } from "../../../config/data-source";
import { Role } from "../../../entities/Role";
import { RolePermission } from "../../../entities/RolePermission";
import { User } from "../../../entities/User";
import {
  permissionAssignmentSchema,
  type PermissionCode,
  type RoleDto
} from "@repo/shared-schema";
import type { CreateRoleInput, RoleListQuery, UpdateRoleInput } from "./roles.schema";

export const DEFAULT_ROLE_NAME = "user";
export const ADMIN_ROLE_NAME = "admin";
export const SUPER_ADMIN_ROLE_NAME = "superadmin";
export const DEFAULT_ROLES = [
  { name: ADMIN_ROLE_NAME, label: "Admin" },
  { name: DEFAULT_ROLE_NAME, label: "User" }
] as const;

const RESERVED_ROLE_NAMES = new Set([
  ADMIN_ROLE_NAME,
  // DEFAULT_ROLE_NAME,
  SUPER_ADMIN_ROLE_NAME
]);

const roleRepository = () => AppDataSource.getRepository(Role);

export class RoleServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
  }
}

function isDuplicateRoleError(err: unknown) {
  return err instanceof QueryFailedError && (err.driverError as { code?: string }).code === "23505";
}

function isReservedRole(role: Role) {
  return role.isSystem || RESERVED_ROLE_NAMES.has(role.name);
}

function assertCanManageGrants(targetPermissions: PermissionCode[], actorPermissions: PermissionCode[]) {
  const actorPermissionSet = new Set(actorPermissions);
  const hasAllPermissions = targetPermissions.every((permission) =>
    actorPermissionSet.has(permission)
  );

  if (!hasAllPermissions) {
    throw new RoleServiceError(403, "Cannot manage permissions outside your effective grants");
  }
}

function rolePermissions(role: Role): PermissionCode[] {
  return permissionAssignmentSchema.parse(
    role.rolePermissions?.map((grant) => grant.permissionCode) ?? []
  );
}

export function toRoleDto(role: Role): RoleDto {
  return {
    id: role.id,
    name: role.name,
    label: role.label,
    description: role.description ?? null,
    isActive: role.isActive,
    isSystem: role.isSystem,
    permissions: rolePermissions(role),
    createdAt: role.createdAt.toISOString(),
    updatedAt: role.updatedAt.toISOString()
  };
}

export const rolesService = {
  findAll(): Promise<Role[]> {
    return roleRepository().find({
      relations: { rolePermissions: true },
      order: { name: "ASC" }
    });
  },

  async findPage(query: RoleListQuery): Promise<{ roles: Role[]; total: number }> {
    const isActiveWhere =
      typeof query.isActive === "boolean" ? { isActive: query.isActive } : {};
    const where = query.q
      ? [
          { ...isActiveWhere, name: ILike(`%${query.q}%`) },
          { ...isActiveWhere, label: ILike(`%${query.q}%`) },
          { ...isActiveWhere, description: ILike(`%${query.q}%`) }
        ]
      : isActiveWhere;

    const [roles, total] = await roleRepository().findAndCount({
      where,
      relations: { rolePermissions: true },
      order: { name: "ASC" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize
    });

    return { roles, total };
  },

  findByName(name: string): Promise<Role | null> {
    return roleRepository().findOne({ where: { name } });
  },

  findById(id: string): Promise<Role | null> {
    return roleRepository().findOne({
      where: { id },
      relations: { rolePermissions: true }
    });
  },

  async findByNames(names: string[]): Promise<Role[]> {
    const uniqueNames = [...new Set(names)];
    return roleRepository().find({ where: { name: In(uniqueNames) } });
  },

  async create(input: CreateRoleInput, actorPermissions: PermissionCode[]): Promise<Role> {
    if (RESERVED_ROLE_NAMES.has(input.name)) {
      throw new RoleServiceError(409, "Reserved role names cannot be created");
    }
    assertCanManageGrants(input.permissions ?? [], actorPermissions);

    try {
      return await AppDataSource.transaction(async (manager) => {
        const role = manager.getRepository(Role).create({
          name: input.name,
          label: input.label,
          description: input.description ?? null,
          isActive: input.isActive ?? true,
          isSystem: false
        });

        const savedRole = await manager.getRepository(Role).save(role);
        const grants = (input.permissions ?? []).map((permissionCode) =>
          manager.getRepository(RolePermission).create({
            roleId: savedRole.id,
            permissionCode
          })
        );
        savedRole.rolePermissions =
          grants.length > 0 ? await manager.getRepository(RolePermission).save(grants) : [];
        return savedRole;
      });
    } catch (err) {
      if (isDuplicateRoleError(err)) {
        throw new RoleServiceError(409, "Role already exists");
      }
      throw err;
    }
  },

  async update(
    roleId: string,
    input: UpdateRoleInput,
    actorPermissions: PermissionCode[]
  ): Promise<Role> {
    return AppDataSource.transaction(async (manager) => {
      const repo = manager.getRepository(Role);
      const lockedRole = await repo.findOne({
        where: { id: roleId },
        lock: { mode: "pessimistic_write" }
      });

      if (!lockedRole) throw new RoleServiceError(404, "Role not found");
      const role = await repo.findOneOrFail({
        where: { id: roleId },
        relations: { rolePermissions: true }
      });
      if (isReservedRole(role)) {
        throw new RoleServiceError(409, "Reserved roles cannot be changed");
      }

      assertCanManageGrants(rolePermissions(role), actorPermissions);
      if (input.permissions !== undefined) {
        assertCanManageGrants(input.permissions, actorPermissions);
      }

      if (input.label !== undefined) role.label = input.label;
      if (input.description !== undefined) role.description = input.description;
      if (input.isActive !== undefined) role.isActive = input.isActive;

      const savedRole = await repo.save(role);
      if (input.permissions === undefined) return savedRole;

      await manager.getRepository(RolePermission).delete({ roleId: savedRole.id });
      const grants = input.permissions.map((permissionCode) =>
        manager.getRepository(RolePermission).create({
          roleId: savedRole.id,
          permissionCode
        })
      );
      savedRole.rolePermissions =
        grants.length > 0 ? await manager.getRepository(RolePermission).save(grants) : [];
      return savedRole;
    });
  },

  async delete(roleId: string, actorPermissions: PermissionCode[]): Promise<Role> {
    return AppDataSource.transaction(async (manager) => {
      const repo = manager.getRepository(Role);
      const lockedRole = await repo.findOne({
        where: { id: roleId },
        lock: { mode: "pessimistic_write" }
      });

      if (!lockedRole) throw new RoleServiceError(404, "Role not found");
      const role = await repo.findOneOrFail({
        where: { id: roleId },
        relations: { rolePermissions: true }
      });
      if (isReservedRole(role)) {
        throw new RoleServiceError(409, "Reserved roles cannot be deleted");
      }

      assertCanManageGrants(rolePermissions(role), actorPermissions);

      const assignedUsers = await manager
        .getRepository(User)
        .createQueryBuilder("user")
        .innerJoin("user.roles", "role", "role.id = :roleId", { roleId: role.id })
        .getCount();
      if (assignedUsers > 0) {
        throw new RoleServiceError(409, "Assigned roles cannot be deleted");
      }

      await repo.remove(role);
      return role;
    });
  },

  async getDefaultRole(): Promise<Role> {
    const existing = await this.findByName(DEFAULT_ROLE_NAME);
    if (existing) return existing;

    return roleRepository().save(
      roleRepository().create({
        name: DEFAULT_ROLE_NAME,
        label: "User",
        isSystem: true
      })
    );
  }
};
