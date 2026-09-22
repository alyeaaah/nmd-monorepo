import { z } from "zod";

export const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(255),
  avatarUrl: z.string().url().optional()
});

export type CreateUserDto = z.infer<typeof createUserSchema>;
