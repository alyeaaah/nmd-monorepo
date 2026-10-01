import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { z } from "zod";
import {
  createRoleRequestSchema,
  dataResponseSchema,
  permissionCatalogueItemSchema,
  roleDtoSchema,
  roleListQuerySchema,
  roleListResponseSchema,
  updateRoleRequestSchema
} from "@repo/shared-schema";

const roleIdSchema = z.string().uuid();
const roleListQueryShape = roleListQuerySchema.shape;

const ListRolesApi = makeEndpoint({
  method: "get",
  path: "/api/v1/roles",
  alias: "listRoles",
  parameters: parametersBuilder()
    .addQuery("q", roleListQueryShape.q)
    .addQuery("isActive", roleListQueryShape.isActive)
    .addQuery("page", roleListQueryShape.page)
    .addQuery("pageSize", roleListQueryShape.pageSize)
    .build(),
  response: roleListResponseSchema
});

const GetRoleApi = makeEndpoint({
  method: "get",
  path: "/api/v1/roles/:id",
  alias: "getRole",
  parameters: parametersBuilder().addPath("id", roleIdSchema).build(),
  response: dataResponseSchema(roleDtoSchema)
});

const CreateRoleApi = makeEndpoint({
  method: "post",
  path: "/api/v1/roles",
  alias: "createRole",
  parameters: parametersBuilder().addBody(createRoleRequestSchema).build(),
  response: dataResponseSchema(roleDtoSchema)
});

const UpdateRoleApi = makeEndpoint({
  method: "patch",
  path: "/api/v1/roles/:id",
  alias: "updateRole",
  parameters: parametersBuilder()
    .addPath("id", roleIdSchema)
    .addBody(updateRoleRequestSchema)
    .build(),
  response: dataResponseSchema(roleDtoSchema)
});

const DeleteRoleApi = makeEndpoint({
  method: "delete",
  path: "/api/v1/roles/:id",
  alias: "deleteRole",
  parameters: parametersBuilder().addPath("id", roleIdSchema).build(),
  response: dataResponseSchema(roleDtoSchema)
});

const ListPermissionsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/permissions",
  alias: "listPermissions",
  response: dataResponseSchema(z.array(permissionCatalogueItemSchema))
});

export const RolesApiEndpoints = [
  ListRolesApi,
  GetRoleApi,
  CreateRoleApi,
  UpdateRoleApi,
  DeleteRoleApi,
  ListPermissionsApi
] satisfies [
  typeof ListRolesApi,
  typeof GetRoleApi,
  typeof CreateRoleApi,
  typeof UpdateRoleApi,
  typeof DeleteRoleApi,
  typeof ListPermissionsApi
];
