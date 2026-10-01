import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";
import { permissionAssignmentSchema } from "./permissions";

export const roleNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z][a-z0-9_-]*$/)
  .transform((value) => value.toLowerCase());

export const createRoleRequestSchema = z.object({
  name: roleNameSchema,
  label: z.string().trim().min(1).max(128),
  description: z.string().trim().max(512).nullable().optional(),
  isActive: z.boolean().optional(),
  permissions: permissionAssignmentSchema.optional()
}).strict();

export const updateRoleRequestSchema = z.object({
  label: z.string().trim().min(1).max(128).optional(),
  description: z.string().trim().max(512).nullable().optional(),
  isActive: z.boolean().optional(),
  permissions: permissionAssignmentSchema.optional()
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: "At least one field must be provided"
});

export const roleListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().min(1).max(128).optional(),
  isActive: z
    .preprocess((value) => {
      if (typeof value === "boolean") return value;
      if (value === "true") return true;
      if (value === "false") return false;
      return value;
    }, z.boolean())
    .optional()
});

export const roleDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  label: z.string(),
  description: z.string().nullable(),
  isActive: z.boolean(),
  isSystem: z.boolean(),
  permissions: permissionAssignmentSchema,
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema
});

export const roleListResponseSchema = z.object({
  data: z.array(roleDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0)
  })
});

export const rolesApi = makeApi([
  {
    method: "get",
    path: "/api/v1/roles",
    alias: "listRoles",
    parameters: [
      {
        name: "query",
        type: "Query",
        schema: roleListQuerySchema
      }
    ],
    response: roleListResponseSchema
  },
  {
    method: "get",
    path: "/api/v1/roles/:id",
    alias: "getRole",
    response: dataResponseSchema(roleDtoSchema)
  },
  {
    method: "post",
    path: "/api/v1/roles",
    alias: "createRole",
    parameters: [{ name: "body", type: "Body", schema: createRoleRequestSchema }],
    response: dataResponseSchema(roleDtoSchema)
  },
  {
    method: "patch",
    path: "/api/v1/roles/:id",
    alias: "updateRole",
    parameters: [{ name: "body", type: "Body", schema: updateRoleRequestSchema }],
    response: dataResponseSchema(roleDtoSchema)
  },
  {
    method: "delete",
    path: "/api/v1/roles/:id",
    alias: "deleteRole",
    response: dataResponseSchema(roleDtoSchema)
  }
]);

export type CreateRoleRequest = z.infer<typeof createRoleRequestSchema>;
export type UpdateRoleRequest = z.infer<typeof updateRoleRequestSchema>;
export type RoleListQuery = z.infer<typeof roleListQuerySchema>;
export type RoleDto = z.infer<typeof roleDtoSchema>;
export type RoleListResponse = z.infer<typeof roleListResponseSchema>;
