import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";
import { permissionCodeSchema } from "./permissions";

const passwordWithLetterAndNumberSchema = z
  .string()
  .regex(
    /^(?=.*[A-Za-z])(?=.*[0-9]).+$/,
    "Password must contain both letters and numbers",
  );

export const registerRequestSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Please enter your email address.")
    .email("Please enter a valid email address.")
    .transform((value) => value.toLowerCase()),
  name: z
    .string()
    .trim()
    .min(1, "Please enter your full name.")
    .max(255, "Name must be 255 characters or fewer."),
  password: passwordWithLetterAndNumberSchema
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer."),
});

export const loginRequestSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Please enter your email address.")
    .email("Please enter a valid email address.")
    .transform((value) => value.toLowerCase()),
  password: passwordWithLetterAndNumberSchema.min(6, "Password must be at least 6 characters."),
});

export const forgotPasswordRequestSchema = z.object({
  email: z
    .string()
    .email()
    .transform((value) => value.toLowerCase()),
});

/**
 * Rules for a password the user chooses (reset and staff invitation); the
 * same as registration: 8-128 characters with a letter and a number.
 */
export const newPasswordSchema = passwordWithLetterAndNumberSchema
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password must be 128 characters or fewer.");

export const resetPasswordRequestSchema = z.object({
  token: z.string().min(32).max(256),
  password: newPasswordSchema,
});

export const validateResetTokenRequestSchema = z.object({
  token: z.string().min(32).max(256),
});

export const validateResetTokenResponseDtoSchema = z.object({
  valid: z.boolean(),
});

export const verifyEmailRequestSchema = z.object({
  token: z.string().min(32).max(256),
});

export const resendVerificationRequestSchema = z.object({
  email: z
    .string()
    .email()
    .transform((value) => value.toLowerCase()),
});

export const acceptStaffInvitationRequestSchema = z.object({
  token: z.string().min(32).max(256),
  // Optional: staff who already have a password keep it.
  password: newPasswordSchema.optional(),
});

export const validateStaffInvitationRequestSchema = z.object({
  token: z.string().min(32).max(256),
});

/**
 * Pre-check for the invitation page. `email` and `requiresPassword` are only
 * set for a usable invitation (`valid: true`).
 */
export const validateStaffInvitationResponseDtoSchema = z.object({
  valid: z.boolean(),
  email: z.string().email().nullable(),
  requiresPassword: z.boolean(),
});

export const googleAuthRequestSchema = z.object({
  idToken: z.string().min(1),
});

export const publicAccountStatusSchema = z.enum(["PENDING", "APPROVED", "REJECTED"]);
export type PublicAccountStatus = z.infer<typeof publicAccountStatusSchema>;

export const authUserDtoSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string(),
  avatarUrl: z.string().url().nullable(),
  authProvider: z.enum(["credentials", "google"]),
  roles: z.array(z.string()),
  permissions: z.array(permissionCodeSchema).default([]),
  /**
   * Legacy compatibility field: professional access was retired. The API
   * returns an empty list; it is not a public account approval signal.
   */
  pendingVerificationPermissions: z.array(permissionCodeSchema).default([]),
  /** Legacy compatibility field: null after professional access retirement. */
  nmdVerificationStatus: z
    .enum(["not_submitted", "pending", "verified", "rejected"])
    .nullable()
    .default(null),
  emailVerifiedAt: isoDateStringSchema.nullable(),
  publicAccountStatus: publicAccountStatusSchema.nullable().default(null),
});

// The session itself travels in an HttpOnly cookie set by the API; it is
// deliberately absent from every response body.
export const authResponseDtoSchema = z.object({
  user: authUserDtoSchema,
});

export const forgotPasswordResponseDtoSchema = z.object({
  message: z.string(),
  resetToken: z.string().optional(),
});

export const authMessageResponseDtoSchema = z.object({
  message: z.string(),
  retryAfterSeconds: z.number().int().nonnegative().optional(),
});

export const staffInvitationResponseDtoSchema = z.object({
  message: z.string(),
  expiresAt: isoDateStringSchema.optional(),
});

export const authApi = makeApi([
  {
    method: "post",
    path: "/api/v1/auth/register",
    alias: "register",
    parameters: [{ name: "body", type: "Body", schema: registerRequestSchema }],
    response: dataResponseSchema(authMessageResponseDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/auth/login",
    alias: "login",
    parameters: [{ name: "body", type: "Body", schema: loginRequestSchema }],
    response: dataResponseSchema(authResponseDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/auth/forgot-password",
    alias: "forgotPassword",
    parameters: [
      { name: "body", type: "Body", schema: forgotPasswordRequestSchema },
    ],
    response: dataResponseSchema(forgotPasswordResponseDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/auth/reset-password",
    alias: "resetPassword",
    parameters: [
      { name: "body", type: "Body", schema: resetPasswordRequestSchema },
    ],
    response: dataResponseSchema(authMessageResponseDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/auth/reset-password/validate",
    alias: "validateResetToken",
    parameters: [
      { name: "body", type: "Body", schema: validateResetTokenRequestSchema },
    ],
    response: dataResponseSchema(validateResetTokenResponseDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/auth/verify-email",
    alias: "verifyEmail",
    parameters: [
      { name: "body", type: "Body", schema: verifyEmailRequestSchema },
    ],
    response: dataResponseSchema(authMessageResponseDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/auth/resend-verification",
    alias: "resendVerification",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: resendVerificationRequestSchema,
      },
    ],
    response: dataResponseSchema(authMessageResponseDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/auth/staff-invitations/accept",
    alias: "acceptStaffInvitation",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: acceptStaffInvitationRequestSchema,
      },
    ],
    response: dataResponseSchema(authResponseDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/auth/staff-invitations/validate",
    alias: "validateStaffInvitation",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: validateStaffInvitationRequestSchema,
      },
    ],
    response: dataResponseSchema(validateStaffInvitationResponseDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/auth/google-auth",
    alias: "googleAuth",
    parameters: [
      { name: "body", type: "Body", schema: googleAuthRequestSchema },
    ],
    response: dataResponseSchema(authResponseDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/auth/logout",
    alias: "logout",
    response: z.unknown(),
  },
  {
    method: "get",
    path: "/api/v1/auth/me",
    alias: "me",
    response: dataResponseSchema(authUserDtoSchema),
  },
]);

export type RegisterRequest = z.infer<typeof registerRequestSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;
export type ValidateResetTokenRequest = z.infer<
  typeof validateResetTokenRequestSchema
>;
export type ValidateResetTokenResponseDto = z.infer<
  typeof validateResetTokenResponseDtoSchema
>;
export type VerifyEmailRequest = z.infer<typeof verifyEmailRequestSchema>;
export type ResendVerificationRequest = z.infer<
  typeof resendVerificationRequestSchema
>;
export type AcceptStaffInvitationRequest = z.infer<
  typeof acceptStaffInvitationRequestSchema
>;
export type ValidateStaffInvitationRequest = z.infer<
  typeof validateStaffInvitationRequestSchema
>;
export type ValidateStaffInvitationResponseDto = z.infer<
  typeof validateStaffInvitationResponseDtoSchema
>;
export type GoogleAuthRequest = z.infer<typeof googleAuthRequestSchema>;
export type AuthUserDto = z.infer<typeof authUserDtoSchema>;
export type AuthResponseDto = z.infer<typeof authResponseDtoSchema>;
export type ForgotPasswordResponseDto = z.infer<
  typeof forgotPasswordResponseDtoSchema
>;
export type AuthMessageResponseDto = z.infer<
  typeof authMessageResponseDtoSchema
>;
export type StaffInvitationResponseDto = z.infer<
  typeof staffInvitationResponseDtoSchema
>;
