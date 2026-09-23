import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { dataResponseSchema } from "@repo/shared-schema";
import {
  authResponseDtoSchema,
  authUserDtoSchema,
  forgotPasswordRequestSchema,
  forgotPasswordResponseDtoSchema,
  loginRequestSchema,
  registerRequestSchema
} from "@repo/shared-schema/v1/auth";

const RegisterApi = makeEndpoint({
  alias: "register",
  method: "post",
  path: "/api/v1/auth/register",
  parameters: parametersBuilder().addBody(registerRequestSchema).build(),
  response: dataResponseSchema(authResponseDtoSchema)
});

const LoginApi = makeEndpoint({
  alias: "login",
  method: "post",
  path: "/api/v1/auth/login",
  parameters: parametersBuilder().addBody(loginRequestSchema).build(),
  response: dataResponseSchema(authResponseDtoSchema)
});

const ForgotPasswordApi = makeEndpoint({
  alias: "forgotPassword",
  method: "post",
  path: "/api/v1/auth/forgot-password",
  parameters: parametersBuilder().addBody(forgotPasswordRequestSchema).build(),
  response: dataResponseSchema(forgotPasswordResponseDtoSchema)
});

const MeApi = makeEndpoint({
  alias: "me",
  method: "get",
  path: "/api/v1/auth/me",
  response: dataResponseSchema(authUserDtoSchema)
});

export const endpoints = {
  RegisterApi,
  LoginApi,
  ForgotPasswordApi,
  MeApi
};

export const AuthApiEndpoints = [
  endpoints.RegisterApi,
  endpoints.LoginApi,
  endpoints.ForgotPasswordApi,
  endpoints.MeApi
] satisfies [
  typeof endpoints.RegisterApi,
  typeof endpoints.LoginApi,
  typeof endpoints.ForgotPasswordApi,
  typeof endpoints.MeApi
];
