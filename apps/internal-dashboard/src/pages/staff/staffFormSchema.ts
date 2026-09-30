import { z } from "zod";
import {
  createUserRequestSchema,
  staffPhoneSchema,
  staffStatusSchema,
  updateStaffRequestSchema
} from "@repo/shared-schema";
import type { StaffUserDto } from "@repo/shared-schema/v1/users";

export const staffFormSchema = z.object({
  name: z.string().trim().min(1, "Full Name is required.").max(255),
  email: z
    .string()
    .trim()
    .min(1, "Email is required.")
    .email("Enter a valid email address.")
    .transform((value) => value.toLowerCase()),
  phone: z
    .preprocess((value) => (value === null || value === undefined ? "" : value), z.string().trim())
    .transform((value) => (value ? value : null))
    .pipe(staffPhoneSchema),
  roles: z.array(z.string()).min(1, "User Role is required."),
  staffStatus: staffStatusSchema,
  mfaPolicy: z.literal("role-based"),
  scopeType: z.literal("all")
});

export type StaffFormValues = z.infer<typeof staffFormSchema>;

export const defaultStaffFormValues: StaffFormValues = {
  name: "",
  email: "",
  phone: null,
  roles: [],
  staffStatus: "Waiting",
  mfaPolicy: "role-based",
  scopeType: "all"
};

export function valuesFromStaff(staff?: StaffUserDto): StaffFormValues {
  if (!staff) return defaultStaffFormValues;

  return {
    name: staff.name,
    email: staff.email,
    phone: staff.phone ?? null,
    roles: [...staff.roles],
    staffStatus: staff.staffStatus,
    mfaPolicy: "role-based",
    scopeType: "all"
  };
}

export function toCreateStaffRequest(values: StaffFormValues) {
  const normalizedValues = staffFormSchema.parse(values);
  return createUserRequestSchema.parse({
    name: normalizedValues.name,
    email: normalizedValues.email,
    phone: normalizedValues.phone,
    roles: normalizedValues.roles,
    staffStatus: normalizedValues.staffStatus
  });
}

export function toUpdateStaffRequest(values: StaffFormValues) {
  const normalizedValues = staffFormSchema.parse(values);
  return updateStaffRequestSchema.parse({
    name: normalizedValues.name,
    email: normalizedValues.email,
    phone: normalizedValues.phone,
    roles: normalizedValues.roles,
    staffStatus: normalizedValues.staffStatus
  });
}
