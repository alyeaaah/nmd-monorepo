import { runInTransaction } from "../../../config/transaction";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import {
  permissionAssignmentSchema,
  type PermissionCode,
  type RoleDto,
} from "@repo/shared-schema";
import type {
  CreateRoleInput,
  RoleListQuery,
  UpdateRoleInput,
} from "./roles.schema";
import {
  roleWithPermissionsInclude,
  type PrismaTx,
  type RoleWithPermissions,
} from "../rbac/prisma-rbac";

export const DEFAULT_ROLE_NAME = "hcp_access";
export const DEFAULT_ROLE_ID = "a30ef455-dda7-41fc-a440-7474e1ea755c";
export const ADMIN_ROLE_NAME = "admin";
export const SUPER_ADMIN_ROLE_NAME = "superadmin";
export const DEFAULT_HCP_PERMISSIONS = [
  "hcp_dashboard.view",
  "hcp_medical_information.view",
  "hcp_journals.view",
  "hcp_premium_content.view",
  "hcp_profile.view",
  "hcp_profile.update",
  "spaces.view",
  "spaces.update",
  "ai_assistant.view",
] as const satisfies readonly PermissionCode[];
export const DEFAULT_ROLES = [
  { name: ADMIN_ROLE_NAME, label: "Admin" },
  { name: DEFAULT_ROLE_NAME, label: "HCP Access" },
] as const;

const RESERVED_ROLE_NAMES = new Set([
  ADMIN_ROLE_NAME,
  SUPER_ADMIN_ROLE_NAME,
]);

export class RoleServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

function isUniqueConflict(err: unknown) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

function isReservedRole(role: Pick<RoleWithPermissions, "name" | "isSystem">) {
  return role.isSystem || RESERVED_ROLE_NAMES.has(role.name);
}

function assertCanManageGrants(
  targetPermissions: PermissionCode[],
  actorPermissions: PermissionCode[],
) {
  const actorPermissionSet = new Set(actorPermissions);
  const hasAllPermissions = targetPermissions.every((permission) =>
    actorPermissionSet.has(permission),
  );

  if (!hasAllPermissions) {
    throw new RoleServiceError(
      403,
      "Cannot manage permissions outside your effective grants",
    );
  }
}

function rolePermissions(role: RoleWithPermissions): PermissionCode[] {
  return permissionAssignmentSchema.parse(
    role.rolePermissions?.map((grant) => grant.permissionCode) ?? [],
  );
}

export function toRoleDto(role: RoleWithPermissions): RoleDto {
  return {
    id: role.id,
    name: role.name,
    label: role.label,
    description: role.description ?? null,
    isActive: role.isActive,
    isSystem: role.isSystem,
    permissions: rolePermissions(role),
    createdAt: role.createdAt.toISOString(),
    updatedAt: role.updatedAt.toISOString(),
  };
}

async function loadRoleForUpdate(tx: PrismaTx, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "roles" WHERE "id" = ${id} FOR UPDATE`;
  return tx.role.findUnique({
    where: { id },
    include: roleWithPermissionsInclude,
  });
}

export const rolesService = {
  findAll(): Promise<RoleWithPermissions[]> {
    return prisma.role.findMany({
      include: roleWithPermissionsInclude,
      orderBy: { name: "asc" },
    });
  },

  async findPage(
    query: RoleListQuery,
  ): Promise<{ roles: RoleWithPermissions[]; total: number }> {
    const where: Prisma.RoleWhereInput = {
      ...(typeof query.isActive === "boolean"
        ? { isActive: query.isActive }
        : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: "insensitive" } },
              { label: { contains: query.q, mode: "insensitive" } },
              { description: { contains: query.q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [roles, total] = await Promise.all([
      prisma.role.findMany({
        where,
        include: roleWithPermissionsInclude,
        orderBy: { name: "asc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.role.count({ where }),
    ]);

    return { roles, total };
  },

  findByName(name: string): Promise<RoleWithPermissions | null> {
    return prisma.role.findUnique({
      where: { name },
      include: roleWithPermissionsInclude,
    });
  },

  findById(id: string): Promise<RoleWithPermissions | null> {
    return prisma.role.findUnique({
      where: { id },
      include: roleWithPermissionsInclude,
    });
  },

  async findByNames(names: string[]): Promise<RoleWithPermissions[]> {
    const uniqueNames = [...new Set(names)];
    return prisma.role.findMany({
      where: { name: { in: uniqueNames } },
      include: roleWithPermissionsInclude,
    });
  },

  async create(
    input: CreateRoleInput,
    actorPermissions: PermissionCode[],
  ): Promise<RoleWithPermissions> {
    if (RESERVED_ROLE_NAMES.has(input.name)) {
      throw new RoleServiceError(409, "Reserved role names cannot be created");
    }
    assertCanManageGrants(input.permissions ?? [], actorPermissions);

    try {
      return await runInTransaction(
        (tx) =>
          tx.role.create({
            data: {
              name: input.name,
              label: input.label,
              description: input.description ?? null,
              isActive: input.isActive ?? true,
              isSystem: false,
              rolePermissions: {
                create: (input.permissions ?? []).map((permissionCode) => ({
                  permissionCode,
                })),
              },
            },
            include: roleWithPermissionsInclude,
          }),
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (err) {
      if (isUniqueConflict(err)) {
        throw new RoleServiceError(409, "Role already exists");
      }
      throw err;
    }
  },

  async update(
    roleId: string,
    input: UpdateRoleInput,
    actorPermissions: PermissionCode[],
  ): Promise<RoleWithPermissions> {
    return runInTransaction(
      async (tx) => {
        const role = await loadRoleForUpdate(tx, roleId);
        if (!role) throw new RoleServiceError(404, "Role not found");
        if (isReservedRole(role)) {
          throw new RoleServiceError(409, "Reserved roles cannot be changed");
        }

        assertCanManageGrants(rolePermissions(role), actorPermissions);
        if (input.permissions !== undefined) {
          assertCanManageGrants(input.permissions, actorPermissions);
          await tx.rolePermission.deleteMany({ where: { roleId } });
        }

        return tx.role.update({
          where: { id: roleId },
          data: {
            ...(input.label !== undefined ? { label: input.label } : {}),
            ...(input.description !== undefined
              ? { description: input.description }
              : {}),
            ...(input.isActive !== undefined
              ? { isActive: input.isActive }
              : {}),
            ...(input.permissions !== undefined
              ? {
                  rolePermissions: {
                    create: input.permissions.map((permissionCode) => ({
                      permissionCode,
                    })),
                  },
                }
              : {}),
          },
          include: roleWithPermissionsInclude,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  async delete(
    roleId: string,
    actorPermissions: PermissionCode[],
  ): Promise<RoleWithPermissions> {
    return runInTransaction(
      async (tx) => {
        const role = await loadRoleForUpdate(tx, roleId);
        if (!role) throw new RoleServiceError(404, "Role not found");
        if (isReservedRole(role)) {
          throw new RoleServiceError(409, "Reserved roles cannot be deleted");
        }

        assertCanManageGrants(rolePermissions(role), actorPermissions);

        const assignedUsers = await tx.userRole.count({ where: { roleId } });
        if (assignedUsers > 0) {
          throw new RoleServiceError(409, "Assigned roles cannot be deleted");
        }

        await tx.role.delete({ where: { id: roleId } });
        return role;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  async getDefaultRole(): Promise<RoleWithPermissions> {
    return runInTransaction(async (tx) => {
      let role = await tx.role.findUnique({
        where: { name: DEFAULT_ROLE_NAME },
      });

      if (!role) {
        const defaultIdIsAvailable = !(await tx.role.findUnique({
          where: { id: DEFAULT_ROLE_ID },
          select: { id: true },
        }));
        role = await tx.role.create({
          data: {
            ...(defaultIdIsAvailable ? { id: DEFAULT_ROLE_ID } : {}),
            name: DEFAULT_ROLE_NAME,
            label: "HCP Access",
            isActive: true,
            isSystem: true,
          },
        });
      } else if (!role.isActive || !role.isSystem || role.label !== "HCP Access") {
        role = await tx.role.update({
          where: { id: role.id },
          data: { label: "HCP Access", isActive: true, isSystem: true },
        });
      }

      await tx.rolePermission.deleteMany({
        where: {
          roleId: role.id,
          permissionCode: { notIn: [...DEFAULT_HCP_PERMISSIONS] },
        },
      });
      await tx.rolePermission.createMany({
        data: DEFAULT_HCP_PERMISSIONS.map((permissionCode) => ({
          roleId: role.id,
          permissionCode,
        })),
        skipDuplicates: true,
      });

      return tx.role.findUniqueOrThrow({
        where: { id: role.id },
        include: roleWithPermissionsInclude,
      });
    });
  },
};
