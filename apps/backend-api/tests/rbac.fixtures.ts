import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { AppDataSource } from "../src/config/data-source";
import { env } from "../src/config/env";
import { Role } from "../src/entities/Role";
import { RolePermission } from "../src/entities/RolePermission";
import { User } from "../src/entities/User";
import type { PermissionCode } from "@repo/shared-schema";

export async function fixtureRole(name: string, grants: PermissionCode[], isActive = true) {
  const roles = AppDataSource.getRepository(Role);
  const role = await roles.save(roles.create({ name, label: name, isActive, isSystem: false }));
  await AppDataSource.getRepository(RolePermission).save(
    grants.map((permissionCode) => ({ roleId: role.id, permissionCode }))
  );
  return role;
}

export async function fixtureUser(roles: Role[]) {
  const id = randomUUID();
  const users = AppDataSource.getRepository(User);
  const user = await users.save(users.create({
    email: `${id}@example.invalid`,
    name: `Fixture ${id.slice(0, 8)}`,
    authProvider: "credentials",
    roles
  }));
  return { user, token: jwt.sign({}, env.JWT_SECRET, { subject: user.id }) };
}
