import { useMemo } from "react";
import { ZodiosHooks } from "@zodios/react";
import { z } from "zod";
import type { HcpJournalListQuery } from "@repo/shared-schema/v1";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { HcpJournalApiEndpoints } from "./endpoints";

export const HcpJournalApiClient = createAuthenticatedZodiosClient(
  HcpJournalApiEndpoints,
);
export const HcpJournalApiHooks = new ZodiosHooks(
  "hcp-journals",
  HcpJournalApiClient,
);

export function normalizeHcpJournalListQuery(
  query: Partial<HcpJournalListQuery> = {},
): HcpJournalListQuery {
  return {
    page: query.page ?? 1,
    pageSize: query.pageSize ?? 9,
    sort: query.sort ?? "newest",
    ...(query.q ? { q: query.q } : {}),
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.accessType ? { accessType: query.accessType } : {}),
    ...(query.year ? { year: query.year } : {}),
  };
}

export function useHcpJournalList(
  query: Partial<HcpJournalListQuery> = {},
  options: { enabled?: boolean } = {},
) {
  const normalizedQuery = useMemo(
    () => normalizeHcpJournalListQuery(query),
    [
      query.page,
      query.pageSize,
      query.q,
      query.categoryId,
      query.accessType,
      query.year,
      query.sort,
    ],
  );

  return HcpJournalApiHooks.useListHcpJournals(
    { queries: normalizedQuery },
    {
      keepPreviousData: true,
      enabled: options.enabled ?? true,
      meta: { showGlobalLoading: false },
    },
  );
}

const journalIdSchema = z.string().regex(/^\d+$/, "Expected numeric id");

export function useHcpJournalDetail(id: string | undefined) {
  return HcpJournalApiHooks.useGetHcpJournal(
    { params: { id: id ?? "0" } },
    { enabled: Boolean(id) && journalIdSchema.safeParse(id).success, meta: { showGlobalLoading: false } },
  );
}

export function useRecentJournalReads(limit = 5, options: { enabled?: boolean } = {}) {
  return HcpJournalApiHooks.useListRecentJournalReads(
    { queries: { limit } },
    { enabled: options.enabled ?? true, meta: { showGlobalLoading: false } },
  );
}
