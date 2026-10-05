import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { dataResponseSchema } from "@repo/shared-schema";
import {
  authResponseDtoSchema,
  authUserDtoSchema,
  forgotPasswordRequestSchema,
  forgotPasswordResponseDtoSchema,
  googleAuthRequestSchema,
  loginRequestSchema,
  registerRequestSchema,
} from "@repo/shared-schema/v1/auth";

const RegisterApi = makeEndpoint({
  alias: "register",
  method: "post",
  path: "/api/v1/auth/register",
  parameters: parametersBuilder().addBody(registerRequestSchema).build(),
  response: dataResponseSchema(authResponseDtoSchema),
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

const GoogleAuthApi = makeEndpoint({
  alias: "googleAuth",
  method: "post",
  path: "/api/v1/auth/google-auth",
  parameters: parametersBuilder().addBody(googleAuthRequestSchema).build(),
  response: dataResponseSchema(authResponseDtoSchema),
});

const MeApi = makeEndpoint({
  alias: "me",
  method: "get",
  path: "/api/v1/auth/me",
  response: dataResponseSchema(authUserDtoSchema),
});

export const endpoints = {
  RegisterApi,
  LoginApi,
  ForgotPasswordApi,
  GoogleAuthApi,
  MeApi,
};

export const AuthApiEndpoints = [
  endpoints.RegisterApi,
  endpoints.LoginApi,
  endpoints.ForgotPasswordApi,
  endpoints.GoogleAuthApi,
  endpoints.MeApi,
] satisfies [
  typeof endpoints.RegisterApi,
  typeof endpoints.LoginApi,
  typeof endpoints.ForgotPasswordApi,
  typeof endpoints.GoogleAuthApi,
  typeof endpoints.MeApi,
];
