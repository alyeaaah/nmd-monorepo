import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { z } from "zod";
import {
  createJournalRequestSchema,
  dataResponseSchema,
  journalDtoSchema,
  journalListQuerySchema,
  journalListResponseSchema,
  publishJournalRequestSchema,
  updateJournalRequestSchema,
} from "@repo/shared-schema";

const journalIdSchema = z.string().regex(/^\d+$/, "Expected numeric id");
const journalListQueryShape = journalListQuerySchema.shape;

const ListJournalsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/journals",
  alias: "listJournals",
  parameters: parametersBuilder()
    .addQuery("q", journalListQueryShape.q)
    .addQuery("categoryId", journalListQueryShape.categoryId)
    .addQuery("publicationStatus", journalListQueryShape.publicationStatus)
    .addQuery("page", journalListQueryShape.page)
    .addQuery("pageSize", journalListQueryShape.pageSize)
    .build(),
  response: journalListResponseSchema,
});

const GetJournalApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/journals/:id",
  alias: "getJournal",
  parameters: parametersBuilder().addPath("id", journalIdSchema).build(),
  response: dataResponseSchema(journalDtoSchema),
});

const CreateJournalApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/journals",
  alias: "createJournal",
  parameters: parametersBuilder().addBody(createJournalRequestSchema).build(),
  response: dataResponseSchema(journalDtoSchema),
});

const UpdateJournalApi = makeEndpoint({
  method: "put",
  path: "/api/v1/admin/journals/:id",
  alias: "updateJournal",
  parameters: parametersBuilder()
    .addPath("id", journalIdSchema)
    .addBody(updateJournalRequestSchema)
    .build(),
  response: dataResponseSchema(journalDtoSchema),
});

const DeleteJournalApi = makeEndpoint({
  method: "delete",
  path: "/api/v1/admin/journals/:id",
  alias: "deleteJournal",
  parameters: parametersBuilder().addPath("id", journalIdSchema).build(),
  response: dataResponseSchema(journalDtoSchema),
});

const PublishJournalApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/journals/:id/publish",
  alias: "publishJournal",
  parameters: parametersBuilder()
    .addPath("id", journalIdSchema)
    .addBody(publishJournalRequestSchema)
    .build(),
  response: dataResponseSchema(journalDtoSchema),
});

export const JournalApiEndpoints = [
  ListJournalsApi,
  GetJournalApi,
  CreateJournalApi,
  UpdateJournalApi,
  DeleteJournalApi,
  PublishJournalApi,
] satisfies [
  typeof ListJournalsApi,
  typeof GetJournalApi,
  typeof CreateJournalApi,
  typeof UpdateJournalApi,
  typeof DeleteJournalApi,
  typeof PublishJournalApi,
];
