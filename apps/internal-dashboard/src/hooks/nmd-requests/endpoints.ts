import { makeEndpoint, parametersBuilder } from "@zodios/core";
import {
  dataResponseSchema,
  decideHcpRequestSchema,
  nmdRequestDtoSchema,
  nmdRequestCounterSchema,
  nmdRequestIdSchema,
  nmdRequestListQuerySchema,
  nmdRequestListResponseSchema,
} from "@repo/shared-schema";

const listQueryShape = nmdRequestListQuerySchema.shape;

const ListHcpRequestsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/nmd-requests",
  alias: "listHcpRequests",
  parameters: parametersBuilder()
    .addQuery("q", listQueryShape.q)
    .addQuery("status", listQueryShape.status)
    .addQuery("createdFrom", listQueryShape.createdFrom)
    .addQuery("page", listQueryShape.page)
    .addQuery("pageSize", listQueryShape.pageSize)
    .build(),
  response: nmdRequestListResponseSchema,
});

const GetHcpRequestApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/nmd-requests/:id",
  alias: "getHcpRequest",
  parameters: parametersBuilder().addPath("id", nmdRequestIdSchema).build(),
  response: dataResponseSchema(nmdRequestDtoSchema),
});

const GetHcpRequestCounterApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/nmd-requests/counter",
  alias: "getHcpRequestCounter",
  response: dataResponseSchema(nmdRequestCounterSchema),
});

const DecideHcpRequestApi = makeEndpoint({
  method: "patch",
  path: "/api/v1/admin/nmd-requests/:id/decision",
  alias: "decideHcpRequest",
  parameters: parametersBuilder()
    .addPath("id", nmdRequestIdSchema)
    .addBody(decideHcpRequestSchema)
    .build(),
  response: dataResponseSchema(nmdRequestDtoSchema),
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
