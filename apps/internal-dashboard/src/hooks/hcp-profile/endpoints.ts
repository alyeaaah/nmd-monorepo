import { makeEndpoint, parametersBuilder } from "@zodios/core";
import {
  dataResponseSchema,
  hcpProfileDtoSchema,
  submitHcpProfileRequestSchema,
  updateHcpProfileRequestSchema,
} from "@repo/shared-schema";

const GetHcpProfileApi = makeEndpoint({
  method: "get",
  path: "/api/v1/hcp/profile",
  alias: "getHcpProfile",
  response: dataResponseSchema(hcpProfileDtoSchema),
});

const SubmitHcpProfileApi = makeEndpoint({
  method: "put",
  path: "/api/v1/hcp/profile",
  alias: "submitHcpProfile",
  parameters: parametersBuilder().addBody(submitHcpProfileRequestSchema).build(),
  response: dataResponseSchema(hcpProfileDtoSchema),
});

const UpdateHcpProfileApi = makeEndpoint({
  method: "patch",
  path: "/api/v1/hcp/profile",
  alias: "updateHcpProfile",
  parameters: parametersBuilder().addBody(updateHcpProfileRequestSchema).build(),
  response: dataResponseSchema(hcpProfileDtoSchema),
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
