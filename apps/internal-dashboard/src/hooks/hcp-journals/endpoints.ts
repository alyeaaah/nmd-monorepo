import { makeEndpoint, parametersBuilder } from "@zodios/core";
import {
  dataResponseSchema,
  hcpJournalDetailDtoSchema,
  hcpJournalListQuerySchema,
  hcpJournalListResponseSchema,
} from "@repo/shared-schema";
import { z } from "zod";

const hcpJournalListQueryShape = hcpJournalListQuerySchema.shape;
const journalIdSchema = z.string().regex(/^\d+$/, "Expected numeric id");

const ListHcpJournalsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/hcp/journals",
  alias: "listHcpJournals",
  parameters: parametersBuilder()
    .addQuery("q", hcpJournalListQueryShape.q)
    .addQuery("categoryId", hcpJournalListQueryShape.categoryId)
    .addQuery("accessType", hcpJournalListQueryShape.accessType)
    .addQuery("year", hcpJournalListQueryShape.year)
    .addQuery("sort", hcpJournalListQueryShape.sort)
    .addQuery("page", hcpJournalListQueryShape.page)
    .addQuery("pageSize", hcpJournalListQueryShape.pageSize)
    .build(),
  response: hcpJournalListResponseSchema,
});

const GetHcpJournalApi = makeEndpoint({
  method: "get",
  path: "/api/v1/hcp/journals/:id",
  alias: "getHcpJournal",
  parameters: parametersBuilder().addPath("id", journalIdSchema).build(),
  response: dataResponseSchema(hcpJournalDetailDtoSchema),
});

export const HcpJournalApiEndpoints = [
  ListHcpJournalsApi,
  GetHcpJournalApi,
] satisfies [
  typeof ListHcpJournalsApi,
  typeof GetHcpJournalApi,
];
