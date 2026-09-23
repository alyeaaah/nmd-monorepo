import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";
import { roleNameSchema } from "./roles";

export const createUserRequestSchema = z.object({
  email: z.string().email().transform((value) => value.toLowerCase()),
  name: z.string().trim().min(1).max(255),
  avatarUrl: z.string().url().optional(),
  roles: z.array(roleNameSchema).min(1).optional()
});

export const setUserRolesRequestSchema = z.object({
  roles: z.array(roleNameSchema).min(1)
});

export const userDtoSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string(),
  avatarUrl: z.string().url().nullable(),
  authProvider: z.enum(["credentials", "google"]),
  roles: z.array(z.string()),
  emailVerifiedAt: isoDateStringSchema.nullable(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema
});

export const usersApi = makeApi([
  {
    method: "get",
    path: "/api/v1/users",
    alias: "listUsers",
    response: dataResponseSchema(z.array(userDtoSchema))
  },
  {
    method: "get",
    path: "/api/v1/users/:id",
    alias: "getUser",
    response: dataResponseSchema(userDtoSchema)
  },
  {
    method: "post",
    path: "/api/v1/users",
    alias: "createUser",
    parameters: [{ name: "body", type: "Body", schema: createUserRequestSchema }],
    response: dataResponseSchema(userDtoSchema)
  },
  {
    method: "put",
    path: "/api/v1/users/:id/roles",
    alias: "setUserRoles",
    parameters: [{ name: "body", type: "Body", schema: setUserRolesRequestSchema }],
    response: dataResponseSchema(userDtoSchema)
  }
]);

export type CreateUserRequest = z.infer<typeof createUserRequestSchema>;
export type SetUserRolesRequest = z.infer<typeof setUserRolesRequestSchema>;
export type UserDto = z.infer<typeof userDtoSchema>;
