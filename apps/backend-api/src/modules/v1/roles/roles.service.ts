import { In } from "typeorm";
import { AppDataSource } from "../../../config/data-source";
import { Role } from "../../../entities/Role";
import type { RoleDto } from "@repo/shared-schema";
import type { CreateRoleInput } from "./roles.schema";

export const DEFAULT_ROLE_NAME = "user";
export const DEFAULT_ROLES = [
  { name: "admin", label: "Admin" },
  { name: DEFAULT_ROLE_NAME, label: "User" }
] as const;

const roleRepository = () => AppDataSource.getRepository(Role);

function toLabel(name: string) {
  return name
    .split(/[-_]/)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ");
}

export function toRoleDto(role: Role): RoleDto {
  return {
    id: role.id,
    name: role.name,
    label: role.label,
    createdAt: role.createdAt.toISOString(),
    updatedAt: role.updatedAt.toISOString()
  };
}

export const rolesService = {
  findAll(): Promise<Role[]> {
    return roleRepository().find({ order: { name: "ASC" } });
  },

  findByName(name: string): Promise<Role | null> {
    return roleRepository().findOne({ where: { name } });
  },

  async findByNames(names: string[]): Promise<Role[]> {
    const uniqueNames = [...new Set(names)];
    return roleRepository().find({ where: { name: In(uniqueNames) } });
  },

  async create(input: CreateRoleInput): Promise<Role> {
    const role = roleRepository().create({
      name: input.name,
      label: input.label ?? toLabel(input.name)
    });

    return roleRepository().save(role);
  },

  async getDefaultRole(): Promise<Role> {
    const existing = await this.findByName(DEFAULT_ROLE_NAME);
    if (existing) return existing;

    return roleRepository().save(
      roleRepository().create({ name: DEFAULT_ROLE_NAME, label: "User" })
    );
  }
};
