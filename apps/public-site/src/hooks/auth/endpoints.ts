import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, publicAccountDetailsSchema } from "@repo/shared-schema";
import {
  authResponseDtoSchema,
  authMessageResponseDtoSchema,
  authUserDtoSchema,
  forgotPasswordRequestSchema,
  forgotPasswordResponseDtoSchema,
  googleAuthRequestSchema,
  loginRequestSchema,
  registerRequestSchema,
  resendVerificationRequestSchema,
  resetPasswordRequestSchema,
  validateResetTokenRequestSchema,
  validateResetTokenResponseDtoSchema,
  validateStaffInvitationRequestSchema,
  validateStaffInvitationResponseDtoSchema,
  verifyEmailRequestSchema,
} from "@repo/shared-schema/v1/auth";

const RegisterApi = makeEndpoint({
  alias: "register",
  method: "post",
  path: "/api/v1/auth/register",
  parameters: parametersBuilder().addBody(registerRequestSchema).build(),
  response: dataResponseSchema(authMessageResponseDtoSchema),
});

const LoginApi = makeEndpoint({
  alias: "login",
  method: "post",
  path: "/api/v1/auth/login",
  parameters: parametersBuilder().addBody(loginRequestSchema).build(),
  response: dataResponseSchema(authResponseDtoSchema),
});

const ForgotPasswordApi = makeEndpoint({
  alias: "forgotPassword",
  method: "post",
  path: "/api/v1/auth/forgot-password",
  parameters: parametersBuilder().addBody(forgotPasswordRequestSchema).build(),
  response: dataResponseSchema(forgotPasswordResponseDtoSchema),
});

const ResetPasswordApi = makeEndpoint({
  alias: "resetPassword",
  method: "post",
  path: "/api/v1/auth/reset-password",
  parameters: parametersBuilder().addBody(resetPasswordRequestSchema).build(),
  response: dataResponseSchema(authMessageResponseDtoSchema),
});

const ValidateResetTokenApi = makeEndpoint({
  alias: "validateResetToken",
  method: "post",
  path: "/api/v1/auth/reset-password/validate",
  parameters: parametersBuilder().addBody(validateResetTokenRequestSchema).build(),
  response: dataResponseSchema(validateResetTokenResponseDtoSchema),
});

const ValidateStaffInvitationApi = makeEndpoint({
  alias: "validateStaffInvitation",
  method: "post",
  path: "/api/v1/auth/staff-invitations/validate",
  parameters: parametersBuilder().addBody(validateStaffInvitationRequestSchema).build(),
  response: dataResponseSchema(validateStaffInvitationResponseDtoSchema),
});

const VerifyEmailApi = makeEndpoint({
  alias: "verifyEmail",
  method: "post",
  path: "/api/v1/auth/verify-email",
  parameters: parametersBuilder().addBody(verifyEmailRequestSchema).build(),
  response: dataResponseSchema(authMessageResponseDtoSchema),
});

const ResendVerificationApi = makeEndpoint({
  alias: "resendVerification",
  method: "post",
  path: "/api/v1/auth/resend-verification",
  parameters: parametersBuilder().addBody(resendVerificationRequestSchema).build(),
  response: dataResponseSchema(authMessageResponseDtoSchema),
});

const GoogleAuthApi = makeEndpoint({
  alias: "googleAuth",
  method: "post",
  path: "/api/v1/auth/google-auth",
  parameters: parametersBuilder().addBody(googleAuthRequestSchema).build(),
  response: dataResponseSchema(authResponseDtoSchema),
});

const LogoutApi = makeEndpoint({
  alias: "logout",
  method: "post",
  path: "/api/v1/auth/logout",
  response: z.unknown(),
});

const MeApi = makeEndpoint({
  alias: "me",
  method: "get",
  path: "/api/v1/auth/me",
  response: dataResponseSchema(authUserDtoSchema),
});

const PublicAccountApi = makeEndpoint({
  alias: "getPublicAccount", method: "get", path: "/api/v1/auth/public-account",
  response: dataResponseSchema(publicAccountDetailsSchema),
});

export const endpoints = {
  RegisterApi,
  LoginApi,
  ForgotPasswordApi,
  ResetPasswordApi,
  ValidateResetTokenApi,
  ValidateStaffInvitationApi,
  VerifyEmailApi,
  ResendVerificationApi,
  GoogleAuthApi,
  LogoutApi,
  MeApi,
  PublicAccountApi,
};

export const AuthApiEndpoints = [
  endpoints.RegisterApi,
  endpoints.LoginApi,
  endpoints.ForgotPasswordApi,
  endpoints.ResetPasswordApi,
  endpoints.ValidateResetTokenApi,
  endpoints.ValidateStaffInvitationApi,
  endpoints.VerifyEmailApi,
  endpoints.ResendVerificationApi,
  endpoints.GoogleAuthApi,
  endpoints.LogoutApi,
  endpoints.MeApi,
  endpoints.PublicAccountApi,
] satisfies [
  typeof endpoints.RegisterApi,
  typeof endpoints.LoginApi,
  typeof endpoints.ForgotPasswordApi,
  typeof endpoints.ResetPasswordApi,
  typeof endpoints.ValidateResetTokenApi,
  typeof endpoints.ValidateStaffInvitationApi,
  typeof endpoints.VerifyEmailApi,
  typeof endpoints.ResendVerificationApi,
  typeof endpoints.GoogleAuthApi,
  typeof endpoints.LogoutApi,
  typeof endpoints.MeApi,
  typeof endpoints.PublicAccountApi,
];
