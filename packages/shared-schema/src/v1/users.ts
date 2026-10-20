import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";
import { roleNameSchema } from "./roles";
import { staffInvitationResponseDtoSchema } from "./auth";

export const staffPhoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[1-9][0-9 .()-]{6,30}$/, "Expected an international phone number")
  .nullable()
  .optional();

export const staffOnboardingStateSchema = z.enum([
  "waiting",
  "active",
  "inactive",
]);
export const staffStatusSchema = z.enum(["Waiting", "Active", "Inactive"]);

export const staffProfileDtoSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  phone: z.string().nullable(),
  isEnabled: z.boolean(),
  onboardingState: staffOnboardingStateSchema,
  staffStatus: staffStatusSchema,
  invitedAt: isoDateStringSchema.nullable(),
  acceptedAt: isoDateStringSchema.nullable(),
  disabledAt: isoDateStringSchema.nullable(),
  removedAt: isoDateStringSchema.nullable(),
  removalReason: z.string().nullable(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
});

export const createUserRequestSchema = z.object({
  email: z
    .string()
    .email()
    .transform((value) => value.toLowerCase()),
  name: z.string().trim().min(1).max(255),
  avatarUrl: z.string().url().optional(),
  roles: z.array(roleNameSchema).min(1).optional(),
  phone: staffPhoneSchema,
  staffStatus: staffStatusSchema.optional(),
});

export const setUserRolesRequestSchema = z.object({
  roles: z.array(roleNameSchema).min(1),
});

export const staffListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().min(1).max(128).optional(),
  status: staffStatusSchema.optional(),
  role: roleNameSchema.optional(),
});

export const updateStaffRequestSchema = z
  .object({
    email: z
      .string()
      .email()
      .transform((value) => value.toLowerCase())
      .optional(),
    name: z.string().trim().min(1).max(255).optional(),
    phone: staffPhoneSchema,
    roles: z.array(roleNameSchema).min(1).optional(),
    staffStatus: staffStatusSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided",
  });

export const removeStaffRequestSchema = z
  .object({
    reason: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .optional()
  .default({});

export const staffRoleOptionsQuerySchema = z.object({
  q: z.string().trim().min(1).max(128).optional(),
  includeInactive: z
    .preprocess((value) => {
      if (typeof value === "boolean") return value;
      if (value === "true") return true;
      if (value === "false") return false;
      return value;
    }, z.boolean())
    .optional()
    .default(false),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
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
  updatedAt: isoDateStringSchema,
});

export const staffUserDtoSchema = userDtoSchema.extend({
  roleLabels: z.array(z.string()),
  phone: z.string().nullable(),
  staffStatus: staffStatusSchema,
  staffProfile: staffProfileDtoSchema,
  scopeSummary: z.object({
    type: z.literal("all"),
    spaceScopeIds: z.array(z.string()),
  }),
  mfa: z.object({
    required: z.boolean(),
    enrolled: z.boolean(),
    verifiedAt: isoDateStringSchema.nullable(),
  }),
});

export const staffListResponseSchema = z.object({
  data: z.array(staffUserDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

export const staffRoleOptionDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  label: z.string(),
  isActive: z.boolean(),
  isSystem: z.boolean(),
});

export const hardDeleteUserResponseSchema = dataResponseSchema(
  z.object({
    id: z.string().uuid(),
    deleted: z.literal(true),
  }),
);

export const usersApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/staff",
    alias: "listUsers",
    parameters: [
      { name: "query", type: "Query", schema: staffListQuerySchema },
    ],
    response: staffListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/admin/staff/:id",
    alias: "getUser",
    response: dataResponseSchema(staffUserDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/staff",
    alias: "createUser",
    parameters: [
      { name: "body", type: "Body", schema: createUserRequestSchema },
    ],
    response: dataResponseSchema(staffUserDtoSchema),
  },
  {
    method: "patch",
    path: "/api/v1/admin/staff/:id",
    alias: "updateUser",
    parameters: [
      { name: "body", type: "Body", schema: updateStaffRequestSchema },
    ],
    response: dataResponseSchema(staffUserDtoSchema),
  },
  {
    method: "delete",
    path: "/api/v1/admin/staff/:id/hard-delete",
    alias: "hardDeleteUser",
    response: hardDeleteUserResponseSchema,
  },
  {
    method: "delete",
    path: "/api/v1/admin/staff/:id",
    alias: "removeUser",
    parameters: [
      { name: "body", type: "Body", schema: removeStaffRequestSchema },
    ],
    response: dataResponseSchema(staffUserDtoSchema),
  },
  {
    method: "put",
    path: "/api/v1/admin/staff/:id/roles",
    alias: "setUserRoles",
    parameters: [
      { name: "body", type: "Body", schema: setUserRolesRequestSchema },
    ],
    response: dataResponseSchema(staffUserDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/staff/:id/invitation",
    alias: "retryStaffInvitation",
    response: dataResponseSchema(staffInvitationResponseDtoSchema),
  },
  {
    method: "get",
    path: "/api/v1/admin/staff/roles/options",
    alias: "listUserRoleOptions",
    parameters: [
      { name: "query", type: "Query", schema: staffRoleOptionsQuerySchema },
    ],
    response: dataResponseSchema(z.array(staffRoleOptionDtoSchema)),
  },
]);

export type CreateUserRequest = z.infer<typeof createUserRequestSchema>;
export type StaffListQuery = z.infer<typeof staffListQuerySchema>;
export type UpdateStaffRequest = z.infer<typeof updateStaffRequestSchema>;
export type RemoveStaffRequest = z.infer<typeof removeStaffRequestSchema>;
export type StaffRoleOptionsQuery = z.infer<typeof staffRoleOptionsQuerySchema>;
export type SetUserRolesRequest = z.infer<typeof setUserRolesRequestSchema>;
export type UserDto = z.infer<typeof userDtoSchema>;
export type StaffProfileDto = z.infer<typeof staffProfileDtoSchema>;
export type StaffUserDto = z.infer<typeof staffUserDtoSchema>;
export type StaffListResponse = z.infer<typeof staffListResponseSchema>;
export type StaffRoleOptionDto = z.infer<typeof staffRoleOptionDtoSchema>;
