import { AppDataSource } from "../../../config/data-source";
import { User } from "../../../entities/User";
import type { UserDto } from "@repo/shared-schema";
import { rolesService } from "../roles/roles.service";

const userRepository = () => AppDataSource.getRepository(User);

export interface CreateUserInput {
  email: string;
  name: string;
  avatarUrl?: string;
  roles?: string[];
}

export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl ?? null,
    authProvider: user.authProvider,
    roles: user.roles?.map((role) => role.name).sort() ?? [],
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString()
  };
}

export const usersService = {
  findAll(): Promise<User[]> {
    return userRepository().find({
      relations: { roles: true },
      order: { createdAt: "DESC" }
    });
  },

  findById(id: string): Promise<User | null> {
    return userRepository().findOne({ where: { id }, relations: { roles: true } });
  },

  findByEmail(email: string): Promise<User | null> {
    return userRepository().findOne({ where: { email }, relations: { roles: true } });
  },

  async create(input: CreateUserInput): Promise<User> {
    const roles = input.roles
      ? await rolesService.findByNames(input.roles)
      : [await rolesService.getDefaultRole()];

    if (input.roles && roles.length !== new Set(input.roles).size) {
      throw new Error("One or more roles do not exist");
    }

    const user = userRepository().create({ ...input, roles });
    return userRepository().save(user);
  },

  async setRoles(user: User, roleNames: string[]): Promise<User> {
    const roles = await rolesService.findByNames(roleNames);
    if (roles.length !== new Set(roleNames).size) {
      throw new Error("One or more roles do not exist");
    }

    user.roles = roles;
    return userRepository().save(user);
  }
};
