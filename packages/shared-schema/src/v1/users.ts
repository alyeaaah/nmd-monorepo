import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";
import { roleNameSchema } from "./roles";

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
});

export const setUserRolesRequestSchema = z.object({
  roles: z.array(roleNameSchema).min(1),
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

export const usersApi = makeApi([
  {
    method: "get",
    path: "/api/v1/users",
    alias: "listUsers",
    response: dataResponseSchema(z.array(staffUserDtoSchema)),
  },
  {
    method: "get",
    path: "/api/v1/users/:id",
    alias: "getUser",
    response: dataResponseSchema(staffUserDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/users",
    alias: "createUser",
    parameters: [
      { name: "body", type: "Body", schema: createUserRequestSchema },
    ],
    response: dataResponseSchema(staffUserDtoSchema),
  },
  {
    method: "put",
    path: "/api/v1/users/:id/roles",
    alias: "setUserRoles",
    parameters: [
      { name: "body", type: "Body", schema: setUserRolesRequestSchema },
    ],
    response: dataResponseSchema(staffUserDtoSchema),
  },
]);

export type CreateUserRequest = z.infer<typeof createUserRequestSchema>;
export type SetUserRolesRequest = z.infer<typeof setUserRolesRequestSchema>;
export type UserDto = z.infer<typeof userDtoSchema>;
export type StaffProfileDto = z.infer<typeof staffProfileDtoSchema>;
export type StaffUserDto = z.infer<typeof staffUserDtoSchema>;
