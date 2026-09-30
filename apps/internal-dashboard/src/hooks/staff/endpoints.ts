import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { z } from "zod";
import {
  createUserRequestSchema,
  dataResponseSchema,
  removeStaffRequestSchema,
  staffListQuerySchema,
  staffListResponseSchema,
  staffRoleOptionDtoSchema,
  staffRoleOptionsQuerySchema,
  staffUserDtoSchema,
  updateStaffRequestSchema
} from "@repo/shared-schema";

const staffIdSchema = z.string().uuid();
const staffListQueryShape = staffListQuerySchema.shape;
const staffRoleOptionsQueryShape = staffRoleOptionsQuerySchema.shape;

const ListStaffApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/staff",
  alias: "listStaff",
  parameters: parametersBuilder()
    .addQuery("q", staffListQueryShape.q)
    .addQuery("status", staffListQueryShape.status)
    .addQuery("role", staffListQueryShape.role)
    .addQuery("page", staffListQueryShape.page)
    .addQuery("pageSize", staffListQueryShape.pageSize)
    .build(),
  response: staffListResponseSchema
});

const GetStaffApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/staff/:id",
  alias: "getStaff",
  parameters: parametersBuilder().addPath("id", staffIdSchema).build(),
  response: dataResponseSchema(staffUserDtoSchema)
});

const CreateStaffApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/staff",
  alias: "createStaff",
  parameters: parametersBuilder().addBody(createUserRequestSchema).build(),
  response: dataResponseSchema(staffUserDtoSchema)
});

const UpdateStaffApi = makeEndpoint({
  method: "patch",
  path: "/api/v1/admin/staff/:id",
  alias: "updateStaff",
  parameters: parametersBuilder()
    .addPath("id", staffIdSchema)
    .addBody(updateStaffRequestSchema)
    .build(),
  response: dataResponseSchema(staffUserDtoSchema)
});

const RemoveStaffApi = makeEndpoint({
  method: "delete",
  path: "/api/v1/admin/staff/:id",
  alias: "removeStaff",
  parameters: parametersBuilder()
    .addPath("id", staffIdSchema)
    .addBody(removeStaffRequestSchema)
    .build(),
  response: dataResponseSchema(staffUserDtoSchema)
});

const ListStaffRoleOptionsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/staff/roles/options",
  alias: "listStaffRoleOptions",
  parameters: parametersBuilder()
    .addQuery("q", staffRoleOptionsQueryShape.q)
    .addQuery("includeInactive", staffRoleOptionsQueryShape.includeInactive)
    .addQuery("pageSize", staffRoleOptionsQueryShape.pageSize)
    .build(),
  response: dataResponseSchema(z.array(staffRoleOptionDtoSchema))
});

export const StaffApiEndpoints = [
  ListStaffApi,
  GetStaffApi,
  CreateStaffApi,
  UpdateStaffApi,
  RemoveStaffApi,
  ListStaffRoleOptionsApi
] satisfies [
  typeof ListStaffApi,
  typeof GetStaffApi,
  typeof CreateStaffApi,
  typeof UpdateStaffApi,
  typeof RemoveStaffApi,
  typeof ListStaffRoleOptionsApi
];
