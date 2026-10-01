export { createUserRequestSchema as createUserSchema } from "@repo/shared-schema";
export { setUserRolesRequestSchema as setUserRolesSchema } from "@repo/shared-schema";
export {
  removeStaffRequestSchema,
  staffListQuerySchema,
  staffInvitationResponseDtoSchema,
  staffRoleOptionsQuerySchema,
  updateStaffRequestSchema,
} from "@repo/shared-schema";
export type {
  CreateUserRequest as CreateUserDto,
  RemoveStaffRequest,
  SetUserRolesRequest as SetUserRolesDto,
  StaffListQuery,
  StaffRoleOptionsQuery,
  UpdateStaffRequest,
} from "@repo/shared-schema";
