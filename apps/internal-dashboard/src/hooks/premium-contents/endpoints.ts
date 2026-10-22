import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { z } from "zod";
import {
  createPremiumContentRequestSchema,
  dataResponseSchema,
  hcpPremiumContentListQuerySchema,
  hcpPremiumContentListResponseSchema,
  premiumContentDtoSchema,
  premiumContentListQuerySchema,
  premiumContentListResponseSchema,
  publishPremiumContentRequestSchema,
  updatePremiumContentRequestSchema,
} from "@repo/shared-schema";

const premiumContentIdSchema = z.string().regex(/^\d+$/, "Expected numeric id");
const premiumContentListQueryShape = premiumContentListQuerySchema.shape;
const hcpPremiumContentListQueryShape = hcpPremiumContentListQuerySchema.shape;

const ListPremiumContentsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/premium-contents",
  alias: "listPremiumContents",
  parameters: parametersBuilder()
    .addQuery("q", premiumContentListQueryShape.q)
    .addQuery("type", premiumContentListQueryShape.type)
    .addQuery("publicationStatus", premiumContentListQueryShape.publicationStatus)
    .addQuery("page", premiumContentListQueryShape.page)
    .addQuery("pageSize", premiumContentListQueryShape.pageSize)
    .build(),
  response: premiumContentListResponseSchema,
});

const GetPremiumContentApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/premium-contents/:id",
  alias: "getPremiumContent",
  parameters: parametersBuilder().addPath("id", premiumContentIdSchema).build(),
  response: dataResponseSchema(premiumContentDtoSchema),
});

const CreatePremiumContentApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/premium-contents",
  alias: "createPremiumContent",
  parameters: parametersBuilder()
    .addBody(createPremiumContentRequestSchema)
    .build(),
  response: dataResponseSchema(premiumContentDtoSchema),
});

const UpdatePremiumContentApi = makeEndpoint({
  method: "put",
  path: "/api/v1/admin/premium-contents/:id",
  alias: "updatePremiumContent",
  parameters: parametersBuilder()
    .addPath("id", premiumContentIdSchema)
    .addBody(updatePremiumContentRequestSchema)
    .build(),
  response: dataResponseSchema(premiumContentDtoSchema),
});

const PatchPremiumContentApi = makeEndpoint({
  method: "patch",
  path: "/api/v1/admin/premium-contents/:id",
  alias: "patchPremiumContent",
  parameters: parametersBuilder()
    .addPath("id", premiumContentIdSchema)
    .addBody(updatePremiumContentRequestSchema)
    .build(),
  response: dataResponseSchema(premiumContentDtoSchema),
});

const PublishPremiumContentApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/premium-contents/:id/publish",
  alias: "publishPremiumContent",
  parameters: parametersBuilder()
    .addPath("id", premiumContentIdSchema)
    .addBody(publishPremiumContentRequestSchema)
    .build(),
  response: dataResponseSchema(premiumContentDtoSchema),
});

const DeletePremiumContentApi = makeEndpoint({
  method: "delete",
  path: "/api/v1/admin/premium-contents/:id",
  alias: "deletePremiumContent",
  parameters: parametersBuilder().addPath("id", premiumContentIdSchema).build(),
  response: dataResponseSchema(premiumContentDtoSchema),
});

const ListHcpPremiumContentsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/hcp/premium-contents",
  alias: "listHcpPremiumContents",
  parameters: parametersBuilder()
    .addQuery("q", hcpPremiumContentListQueryShape.q)
    .addQuery(
      "therapeuticArea",
      hcpPremiumContentListQueryShape.therapeuticArea,
    )
    .addQuery("type", hcpPremiumContentListQueryShape.type)
    .addQuery("year", hcpPremiumContentListQueryShape.year)
    .addQuery("sort", hcpPremiumContentListQueryShape.sort)
    .addQuery("page", hcpPremiumContentListQueryShape.page)
    .addQuery("pageSize", hcpPremiumContentListQueryShape.pageSize)
    .build(),
  response: hcpPremiumContentListResponseSchema,
});

const GetHcpPremiumContentApi = makeEndpoint({
  method: "get",
  path: "/api/v1/hcp/premium-contents/:id",
  alias: "getHcpPremiumContent",
  parameters: parametersBuilder().addPath("id", premiumContentIdSchema).build(),
  response: dataResponseSchema(premiumContentDtoSchema),
});

export const PremiumContentApiEndpoints = [
  ListPremiumContentsApi,
  GetPremiumContentApi,
  CreatePremiumContentApi,
  UpdatePremiumContentApi,
  PatchPremiumContentApi,
  PublishPremiumContentApi,
  DeletePremiumContentApi,
  ListHcpPremiumContentsApi,
  GetHcpPremiumContentApi,
] satisfies [
  typeof ListPremiumContentsApi,
  typeof GetPremiumContentApi,
  typeof CreatePremiumContentApi,
  typeof UpdatePremiumContentApi,
  typeof PatchPremiumContentApi,
  typeof PublishPremiumContentApi,
  typeof DeletePremiumContentApi,
  typeof ListHcpPremiumContentsApi,
  typeof GetHcpPremiumContentApi,
];
