import { AppDataSource } from "../../config/data-source";
import { User } from "../../entities/User";

const userRepository = () => AppDataSource.getRepository(User);

export interface CreateUserInput {
  email: string;
  name: string;
  avatarUrl?: string;
}

export const usersService = {
  findAll(): Promise<User[]> {
    return userRepository().find({ order: { createdAt: "DESC" } });
  },

  findById(id: string): Promise<User | null> {
    return userRepository().findOne({ where: { id } });
  },

  findByEmail(email: string): Promise<User | null> {
    return userRepository().findOne({ where: { email } });
  },

  async create(input: CreateUserInput): Promise<User> {
    const user = userRepository().create(input);
    return userRepository().save(user);
  }
};
