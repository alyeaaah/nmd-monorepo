import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { z } from "zod";
import {
  createNewsRequestSchema,
  dataResponseSchema,
  newsDtoSchema,
  newsApi,
  newsListQuerySchema,
  newsListResponseSchema,
  publishNewsRequestSchema,
  updateNewsRequestSchema,
} from "@repo/shared-schema";

const newsIdSchema = z.string().regex(/^\d+$/, "Expected numeric id");
const newsListQueryShape = newsListQuerySchema.shape;

const ListNewsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/news",
  alias: "listNews",
  parameters: parametersBuilder()
    .addQuery("q", newsListQueryShape.q)
    .addQuery("categoryId", newsListQueryShape.categoryId)
    .addQuery("reviewState", newsListQueryShape.reviewState)
    .addQuery("publicationStatus", newsListQueryShape.publicationStatus)
    .addQuery("createdFrom", newsListQueryShape.createdFrom)
    .addQuery("sortBy", newsListQueryShape.sortBy)
    .addQuery("sortOrder", newsListQueryShape.sortOrder)
    .addQuery("page", newsListQueryShape.page)
    .addQuery("pageSize", newsListQueryShape.pageSize)
    .build(),
  response: newsListResponseSchema,
});

const GetNewsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/news/:id",
  alias: "getNews",
  parameters: parametersBuilder().addPath("id", newsIdSchema).build(),
  response: dataResponseSchema(newsDtoSchema),
});

const CreateNewsApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/news",
  alias: "createNews",
  parameters: parametersBuilder().addBody(createNewsRequestSchema).build(),
  response: dataResponseSchema(newsDtoSchema),
});

const UpdateNewsApi = makeEndpoint({
  method: "put",
  path: "/api/v1/admin/news/:id",
  alias: "updateNews",
  parameters: parametersBuilder()
    .addPath("id", newsIdSchema)
    .addBody(updateNewsRequestSchema)
    .build(),
  response: dataResponseSchema(newsDtoSchema),
});

const PatchNewsApi = makeEndpoint({
  method: "patch",
  path: "/api/v1/admin/news/:id",
  alias: "patchNews",
  parameters: parametersBuilder()
    .addPath("id", newsIdSchema)
    .addBody(updateNewsRequestSchema)
    .build(),
  response: dataResponseSchema(newsDtoSchema),
});

const PublishNewsApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/news/:id/publish",
  alias: "publishNews",
  parameters: parametersBuilder()
    .addPath("id", newsIdSchema)
    .addBody(publishNewsRequestSchema)
    .build(),
  response: dataResponseSchema(newsDtoSchema),
});

const DeleteNewsApi = makeEndpoint({
  method: "delete",
  path: "/api/v1/admin/news/:id",
  alias: "deleteNews",
  parameters: parametersBuilder()
    .addPath("id", newsIdSchema)
    .addQuery("expectedRevisionVersion", z.number().int().positive().optional())
    .build(),
  response: dataResponseSchema(newsDtoSchema),
});

export const NewsApiEndpoints = [
  newsApi[0], newsApi[1], newsApi[2],
  ListNewsApi,
  GetNewsApi,
  CreateNewsApi,
  UpdateNewsApi,
  PatchNewsApi,
  PublishNewsApi,
  DeleteNewsApi,
] satisfies [
  typeof newsApi[0], typeof newsApi[1], typeof newsApi[2],
  typeof ListNewsApi,
  typeof GetNewsApi,
  typeof CreateNewsApi,
  typeof UpdateNewsApi,
  typeof PatchNewsApi,
  typeof PublishNewsApi,
  typeof DeleteNewsApi,
];
