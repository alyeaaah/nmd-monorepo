import { useMemo } from "react";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import { z } from "zod";
import type { JournalCategoryListQuery } from "@repo/shared-schema";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { JournalCategoriesApiEndpoints } from "./endpoints";

export const journalCategoriesKeys = {
  all: [{ api: "journal-categories" }] as const,
  lists: () => JournalCategoriesApiHooks.getKeyByAlias("listJournalCategories"),
  list: (query: JournalCategoryListQuery) =>
    JournalCategoriesApiHooks.getKeyByAlias("listJournalCategories", {
      queries: query,
    }),
  detail: (id: string) =>
    JournalCategoriesApiHooks.getKeyByAlias("getJournalCategory", {
      params: { id },
    }),
  options: () =>
    JournalCategoriesApiHooks.getKeyByAlias("listJournalCategoryOptions"),
};

export const JournalCategoriesApiClient =
  createAuthenticatedZodiosClient(JournalCategoriesApiEndpoints);
export const JournalCategoriesApiHooks = new ZodiosHooks(
  "journal-categories",
  JournalCategoriesApiClient,
);

const journalCategoryIdSchema = z.string().regex(/^\d+$/, "Expected numeric id");

export function normalizeJournalCategoryListQuery(
  query: Partial<JournalCategoryListQuery> = {},
): JournalCategoryListQuery {
  return {
    page: query.page ?? 1,
    pageSize: query.pageSize ?? 20,
    ...(query.q ? { q: query.q } : {}),
    ...(query.status === undefined ? {} : { status: query.status }),
  };
}

export function useJournalCategoryList(
  query: Partial<JournalCategoryListQuery> = {},
) {
  const normalizedQuery = useMemo(
    () => normalizeJournalCategoryListQuery(query),
    [query.page, query.pageSize, query.q, query.status],
  );

  return JournalCategoriesApiHooks.useListJournalCategories(
    { queries: normalizedQuery },
    { keepPreviousData: false },
  );
}

export function useJournalCategoryDetail(id: string | undefined) {
  const parsedId = id ? journalCategoryIdSchema.safeParse(id) : undefined;
  const categoryId = parsedId?.success ? parsedId.data : undefined;

  return JournalCategoriesApiHooks.useGetJournalCategory(
    { params: { id: categoryId ?? "0" } },
    { enabled: Boolean(categoryId) },
  );
}

export function useJournalCategoryOptions(pageSize = 100, showGlobalLoading = true) {
  return JournalCategoriesApiHooks.useListJournalCategoryOptions(
    { queries: { pageSize } },
    { staleTime: 1000 * 60 * 5, meta: { showGlobalLoading } },
  );
}

export function useCreateJournalCategory() {
  return JournalCategoriesApiHooks.useCreateJournalCategory();
}

export function useUpdateJournalCategory(id: string) {
  return JournalCategoriesApiHooks.useUpdateJournalCategory({ params: { id } });
}

export function useDeleteJournalCategory(id: string) {
  return JournalCategoriesApiHooks.useDeleteJournalCategory({ params: { id } });
}

function isJournalCategoryQueryPath(queryKey: QueryKey, path: string) {
  const firstKey = queryKey[0];
  return Boolean(
    firstKey &&
      typeof firstKey === "object" &&
      "api" in firstKey &&
      firstKey.api === "journal-categories" &&
      "path" in firstKey &&
      firstKey.path === path,
  );
}

export function isJournalCategoryListQuery(query: Query) {
  return isJournalCategoryQueryPath(
    query.queryKey,
    "/api/v1/admin/journals/categories",
  );
}

export async function refreshJournalCategoryLists(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ predicate: isJournalCategoryListQuery });
}

export async function refreshAfterJournalCategoryMutation(
  queryClient: QueryClient,
  options: { categoryId?: string; removeDetail?: boolean } = {},
) {
  if (options.categoryId) {
    if (options.removeDetail) {
      queryClient.removeQueries({
        queryKey: journalCategoriesKeys.detail(options.categoryId),
      });
    } else {
      await queryClient.invalidateQueries({
        queryKey: journalCategoriesKeys.detail(options.categoryId),
      });
    }
  }

  await refreshJournalCategoryLists(queryClient);
}
