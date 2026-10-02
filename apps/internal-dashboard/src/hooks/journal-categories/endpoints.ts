import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { z } from "zod";
import {
  createJournalCategoryRequestSchema,
  dataResponseSchema,
  journalCategoryDtoSchema,
  journalCategoryListQuerySchema,
  journalCategoryListResponseSchema,
  journalCategoryOptionDtoSchema,
  updateJournalCategoryRequestSchema,
} from "@repo/shared-schema";

const journalCategoryIdSchema = z.string().regex(/^\d+$/, "Expected numeric id");
const journalCategoryListQueryShape = journalCategoryListQuerySchema.shape;

const ListJournalCategoriesApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/journals/categories",
  alias: "listJournalCategories",
  parameters: parametersBuilder()
    .addQuery("q", journalCategoryListQueryShape.q)
    .addQuery("status", journalCategoryListQueryShape.status)
    .addQuery("page", journalCategoryListQueryShape.page)
    .addQuery("pageSize", journalCategoryListQueryShape.pageSize)
    .build(),
  response: journalCategoryListResponseSchema,
});

const ListJournalCategoryOptionsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/journals/categories/options",
  alias: "listJournalCategoryOptions",
  parameters: parametersBuilder()
    .addQuery("pageSize", z.coerce.number().int().min(1).max(100).optional())
    .build(),
  response: dataResponseSchema(z.array(journalCategoryOptionDtoSchema)),
});

const GetJournalCategoryApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/journals/categories/:id",
  alias: "getJournalCategory",
  parameters: parametersBuilder().addPath("id", journalCategoryIdSchema).build(),
  response: dataResponseSchema(journalCategoryDtoSchema),
});

const CreateJournalCategoryApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/journals/categories",
  alias: "createJournalCategory",
  parameters: parametersBuilder()
    .addBody(createJournalCategoryRequestSchema)
    .build(),
  response: dataResponseSchema(journalCategoryDtoSchema),
});

const UpdateJournalCategoryApi = makeEndpoint({
  method: "put",
  path: "/api/v1/admin/journals/categories/:id",
  alias: "updateJournalCategory",
  parameters: parametersBuilder()
    .addPath("id", journalCategoryIdSchema)
    .addBody(updateJournalCategoryRequestSchema)
    .build(),
  response: dataResponseSchema(journalCategoryDtoSchema),
});

const DeleteJournalCategoryApi = makeEndpoint({
  method: "delete",
  path: "/api/v1/admin/journals/categories/:id",
  alias: "deleteJournalCategory",
  parameters: parametersBuilder().addPath("id", journalCategoryIdSchema).build(),
  response: dataResponseSchema(journalCategoryDtoSchema),
});

export const JournalCategoriesApiEndpoints = [
  ListJournalCategoriesApi,
  ListJournalCategoryOptionsApi,
  GetJournalCategoryApi,
  CreateJournalCategoryApi,
  UpdateJournalCategoryApi,
  DeleteJournalCategoryApi,
] satisfies [
  typeof ListJournalCategoriesApi,
  typeof ListJournalCategoryOptionsApi,
  typeof GetJournalCategoryApi,
  typeof CreateJournalCategoryApi,
  typeof UpdateJournalCategoryApi,
  typeof DeleteJournalCategoryApi,
];
