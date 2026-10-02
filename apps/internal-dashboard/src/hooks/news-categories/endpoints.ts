import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { z } from "zod";
import {
  createNewsCategoryRequestSchema,
  dataResponseSchema,
  newsCategoryDtoSchema,
  newsCategoryListQuerySchema,
  newsCategoryListResponseSchema,
  newsCategoryOptionDtoSchema,
  updateNewsCategoryRequestSchema,
} from "@repo/shared-schema";

const newsCategoryIdSchema = z.string().regex(/^\d+$/, "Expected numeric id");
const newsCategoryListQueryShape = newsCategoryListQuerySchema.shape;

const ListNewsCategoriesApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/news/categories",
  alias: "listNewsCategories",
  parameters: parametersBuilder()
    .addQuery("q", newsCategoryListQueryShape.q)
    .addQuery("status", newsCategoryListQueryShape.status)
    .addQuery("page", newsCategoryListQueryShape.page)
    .addQuery("pageSize", newsCategoryListQueryShape.pageSize)
    .build(),
  response: newsCategoryListResponseSchema,
});

const ListNewsCategoryOptionsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/news/categories/options",
  alias: "listNewsCategoryOptions",
  parameters: parametersBuilder()
    .addQuery("pageSize", z.coerce.number().int().min(1).max(100).optional())
    .build(),
  response: dataResponseSchema(z.array(newsCategoryOptionDtoSchema)),
});

const GetNewsCategoryApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/news/categories/:id",
  alias: "getNewsCategory",
  parameters: parametersBuilder().addPath("id", newsCategoryIdSchema).build(),
  response: dataResponseSchema(newsCategoryDtoSchema),
});

const CreateNewsCategoryApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/news/categories",
  alias: "createNewsCategory",
  parameters: parametersBuilder()
    .addBody(createNewsCategoryRequestSchema)
    .build(),
  response: dataResponseSchema(newsCategoryDtoSchema),
});

const UpdateNewsCategoryApi = makeEndpoint({
  method: "put",
  path: "/api/v1/admin/news/categories/:id",
  alias: "updateNewsCategory",
  parameters: parametersBuilder()
    .addPath("id", newsCategoryIdSchema)
    .addBody(updateNewsCategoryRequestSchema)
    .build(),
  response: dataResponseSchema(newsCategoryDtoSchema),
});

const DeleteNewsCategoryApi = makeEndpoint({
  method: "delete",
  path: "/api/v1/admin/news/categories/:id",
  alias: "deleteNewsCategory",
  parameters: parametersBuilder().addPath("id", newsCategoryIdSchema).build(),
  response: dataResponseSchema(newsCategoryDtoSchema),
});

export const NewsCategoriesApiEndpoints = [
  ListNewsCategoriesApi,
  ListNewsCategoryOptionsApi,
  GetNewsCategoryApi,
  CreateNewsCategoryApi,
  UpdateNewsCategoryApi,
  DeleteNewsCategoryApi,
] satisfies [
  typeof ListNewsCategoriesApi,
  typeof ListNewsCategoryOptionsApi,
  typeof GetNewsCategoryApi,
  typeof CreateNewsCategoryApi,
  typeof UpdateNewsCategoryApi,
  typeof DeleteNewsCategoryApi,
];
