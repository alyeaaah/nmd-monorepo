import { makeEndpoint, parametersBuilder } from "@zodios/core";
import {
  dataResponseSchema,
  decideHcpRequestSchema,
  hcpRequestDtoSchema,
  hcpRequestCounterSchema,
  hcpRequestIdSchema,
  hcpRequestListQuerySchema,
  hcpRequestListResponseSchema,
} from "@repo/shared-schema";

const listQueryShape = hcpRequestListQuerySchema.shape;

const ListHcpRequestsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/hcp-requests",
  alias: "listHcpRequests",
  parameters: parametersBuilder()
    .addQuery("q", listQueryShape.q)
    .addQuery("status", listQueryShape.status)
    .addQuery("createdFrom", listQueryShape.createdFrom)
    .addQuery("page", listQueryShape.page)
    .addQuery("pageSize", listQueryShape.pageSize)
    .build(),
  response: hcpRequestListResponseSchema,
});

const GetHcpRequestApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/hcp-requests/:id",
  alias: "getHcpRequest",
  parameters: parametersBuilder().addPath("id", hcpRequestIdSchema).build(),
  response: dataResponseSchema(hcpRequestDtoSchema),
});

const GetHcpRequestCounterApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/hcp-requests/counter",
  alias: "getHcpRequestCounter",
  response: dataResponseSchema(hcpRequestCounterSchema),
});

const DecideHcpRequestApi = makeEndpoint({
  method: "patch",
  path: "/api/v1/admin/hcp-requests/:id/decision",
  alias: "decideHcpRequest",
  parameters: parametersBuilder()
    .addPath("id", hcpRequestIdSchema)
    .addBody(decideHcpRequestSchema)
    .build(),
  response: dataResponseSchema(hcpRequestDtoSchema),
});

export const HcpRequestsApiEndpoints = [
  ListHcpRequestsApi,
  GetHcpRequestCounterApi,
  GetHcpRequestApi,
  DecideHcpRequestApi,
] satisfies [
  typeof ListHcpRequestsApi,
  typeof GetHcpRequestCounterApi,
  typeof GetHcpRequestApi,
  typeof DecideHcpRequestApi,
];
