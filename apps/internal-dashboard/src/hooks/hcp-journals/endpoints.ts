import { makeEndpoint, parametersBuilder } from "@zodios/core";
import {
  dataResponseSchema,
  journalReadStatusSchema,
  updateJournalReadStatusSchema,
  hcpJournalDetailDtoSchema,
  hcpJournalListQuerySchema,
  hcpJournalListResponseSchema,
  recentJournalReadDtoSchema,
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

const GetJournalReadStatusApi = makeEndpoint({
  method: "get",
  path: "/api/v1/hcp/journals/:id/read-status",
  alias: "getJournalReadStatus",
  parameters: parametersBuilder().addPath("id", journalIdSchema).build(),
  response: dataResponseSchema(journalReadStatusSchema),
});
const SetJournalReadStatusApi = makeEndpoint({
  method: "put",
  path: "/api/v1/hcp/journals/:id/read-status",
  alias: "setJournalReadStatus",
  parameters: parametersBuilder().addPath("id", journalIdSchema).addBody(updateJournalReadStatusSchema).build(),
  response: dataResponseSchema(journalReadStatusSchema),
});

const ListRecentJournalReadsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/hcp/journals/reads/recent",
  alias: "listRecentJournalReads",
  parameters: parametersBuilder()
    .addQuery("limit", z.number().int().min(1).max(20).optional())
    .build(),
  response: dataResponseSchema(z.array(recentJournalReadDtoSchema)),
});

export const HcpJournalApiEndpoints = [
  ListHcpJournalsApi,
  GetHcpJournalApi,
  GetJournalReadStatusApi,
  SetJournalReadStatusApi,
  ListRecentJournalReadsApi,
] satisfies [
  typeof ListHcpJournalsApi,
  typeof GetHcpJournalApi,
  typeof GetJournalReadStatusApi,
  typeof SetJournalReadStatusApi,
  typeof ListRecentJournalReadsApi,
];
