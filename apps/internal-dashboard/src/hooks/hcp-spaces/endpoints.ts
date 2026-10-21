import { makeApi, makeEndpoint, parametersBuilder } from "@zodios/core";
import { z } from "zod";
import {
  dataResponseSchema,
  hcpSpaceFeedApi,
  hcpSpaceListQuerySchema,
  hcpSpaceListResponseSchema,
  spaceIdSchema,
} from "@repo/shared-schema";

const query = hcpSpaceListQuerySchema.shape;

const ListHcpSpaces = makeEndpoint({
  method: "get",
  path: "/api/v1/hcp/spaces",
  alias: "listHcpSpaces",
  parameters: parametersBuilder()
    .addQuery("q", query.q)
    .addQuery("accessType", query.accessType)
    .addQuery("joinStatus", query.joinStatus)
    .addQuery("page", query.page)
    .addQuery("pageSize", query.pageSize)
    .build(),
  response: hcpSpaceListResponseSchema,
});

const JoinHcpSpace = makeEndpoint({
  method: "post",
  path: "/api/v1/hcp/spaces/:id/join",
  alias: "joinHcpSpace",
  parameters: parametersBuilder().addPath("id", spaceIdSchema).build(),
  response: dataResponseSchema(
    z.object({
      spaceId: spaceIdSchema,
      joinStatus: z.enum(["pending", "active"]),
    }),
  ),
});

export const HcpSpacesApiEndpoints = makeApi([
  ListHcpSpaces,
  JoinHcpSpace,
  ...hcpSpaceFeedApi,
]);
