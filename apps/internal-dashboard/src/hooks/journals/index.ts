import { useMemo } from "react";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import { z } from "zod";
import type { JournalListQuery } from "@repo/shared-schema/v1";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { JournalApiEndpoints } from "./endpoints";

export const JournalApiClient =
  createAuthenticatedZodiosClient(JournalApiEndpoints);
export const JournalApiHooks = new ZodiosHooks("journals", JournalApiClient);

export const journalKeys = {
  all: [{ api: "journals" }] as const,
  lists: () => JournalApiHooks.getKeyByAlias("listJournals"),
  list: (query: JournalListQuery) =>
    JournalApiHooks.getKeyByAlias("listJournals", { queries: query }),
  detail: (id: string) =>
    JournalApiHooks.getKeyByAlias("getJournal", { params: { id } }),
};

export function normalizeJournalListQuery(
  query: Partial<JournalListQuery> = {},
): JournalListQuery {
  return {
    page: query.page ?? 1,
    pageSize: query.pageSize ?? 20,
    ...(query.q ? { q: query.q } : {}),
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.publicationStatus
      ? { publicationStatus: query.publicationStatus }
      : {}),
  };
}

export function useJournalList(query: Partial<JournalListQuery> = {}) {
  const normalizedQuery = useMemo(
    () => normalizeJournalListQuery(query),
    [
      query.page,
      query.pageSize,
      query.q,
      query.categoryId,
      query.publicationStatus,
    ],
  );

  return JournalApiHooks.useListJournals(
    { queries: normalizedQuery },
    { keepPreviousData: false },
  );
}

const journalIdSchema = z.string().regex(/^\d+$/, "Expected numeric id");

export function useJournalDetail(id: string | undefined) {
  return JournalApiHooks.useGetJournal(
    { params: { id: id ?? "0" } },
    { enabled: Boolean(id) && journalIdSchema.safeParse(id).success },
  );
}

export function useCreateJournal() {
  return JournalApiHooks.useCreateJournal();
}

export function useUpdateJournal(id: string) {
  return JournalApiHooks.useUpdateJournal({ params: { id } });
}

export function usePublishJournal(id: string) {
  return JournalApiHooks.usePublishJournal({ params: { id } });
}

export function useDeleteJournal(id: string) {
  return JournalApiHooks.useDeleteJournal({ params: { id } });
}

function isJournalQueryPath(queryKey: QueryKey, path: string) {
  const firstKey = queryKey[0];
  return Boolean(
    firstKey &&
      typeof firstKey === "object" &&
      "api" in firstKey &&
      firstKey.api === "journals" &&
      "path" in firstKey &&
      firstKey.path === path,
  );
}

export function isJournalListQuery(query: Query) {
  return isJournalQueryPath(query.queryKey, "/api/v1/admin/journals");
}

export async function refreshJournalLists(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ predicate: isJournalListQuery });
}

export async function refreshAfterJournalMutation(
  queryClient: QueryClient,
  options: { journalId?: string; removeDetail?: boolean } = {},
) {
  if (options.journalId) {
    if (options.removeDetail) {
      queryClient.removeQueries({
        queryKey: journalKeys.detail(options.journalId),
      });
    } else {
      await queryClient.invalidateQueries({
        queryKey: journalKeys.detail(options.journalId),
      });
    }
  }

  await refreshJournalLists(queryClient);
}
