import { makeEndpoint, parametersBuilder } from "@zodios/core";
import {
  dataResponseSchema,
  nmdProfileDtoSchema,
  submitHcpProfileRequestSchema,
  updateHcpProfileRequestSchema,
} from "@repo/shared-schema";

const GetHcpProfileApi = makeEndpoint({
  method: "get",
  path: "/api/v1/nmd/profile",
  alias: "getHcpProfile",
  response: dataResponseSchema(nmdProfileDtoSchema),
});

const SubmitHcpProfileApi = makeEndpoint({
  method: "put",
  path: "/api/v1/nmd/profile",
  alias: "submitHcpProfile",
  parameters: parametersBuilder().addBody(submitHcpProfileRequestSchema).build(),
  response: dataResponseSchema(nmdProfileDtoSchema),
});

const UpdateHcpProfileApi = makeEndpoint({
  method: "patch",
  path: "/api/v1/nmd/profile",
  alias: "updateHcpProfile",
  parameters: parametersBuilder().addBody(updateHcpProfileRequestSchema).build(),
  response: dataResponseSchema(nmdProfileDtoSchema),
});

export const HcpProfileApiEndpoints = [
  GetHcpProfileApi,
  SubmitHcpProfileApi,
  UpdateHcpProfileApi,
] satisfies [
  typeof GetHcpProfileApi,
  typeof SubmitHcpProfileApi,
  typeof UpdateHcpProfileApi,
];
