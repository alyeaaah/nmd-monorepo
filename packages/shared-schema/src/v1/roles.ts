import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

export const roleNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z][a-z0-9_-]*$/)
  .transform((value) => value.toLowerCase());

export const createRoleRequestSchema = z.object({
  name: roleNameSchema,
  label: z.string().trim().min(1).max(128).optional()
});

export const roleDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  label: z.string(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema
});

export const rolesApi = makeApi([
  {
    method: "get",
    path: "/api/v1/roles",
    alias: "listRoles",
    response: dataResponseSchema(z.array(roleDtoSchema))
  },
  {
    method: "post",
    path: "/api/v1/roles",
    alias: "createRole",
    parameters: [{ name: "body", type: "Body", schema: createRoleRequestSchema }],
    response: dataResponseSchema(roleDtoSchema)
  }
]);

export type CreateRoleRequest = z.infer<typeof createRoleRequestSchema>;
export type RoleDto = z.infer<typeof roleDtoSchema>;
