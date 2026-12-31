import { useMemo } from "react";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import { z } from "zod";
import type { NewsCategoryListQuery } from "@repo/shared-schema";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { NewsCategoriesApiEndpoints } from "./endpoints";

export const newsCategoriesKeys = {
  all: [{ api: "news-categories" }] as const,
  lists: () => NewsCategoriesApiHooks.getKeyByAlias("listNewsCategories"),
  list: (query: NewsCategoryListQuery) =>
    NewsCategoriesApiHooks.getKeyByAlias("listNewsCategories", {
      queries: query,
    }),
  detail: (id: string) =>
    NewsCategoriesApiHooks.getKeyByAlias("getNewsCategory", {
      params: { id },
    }),
  options: () =>
    NewsCategoriesApiHooks.getKeyByAlias("listNewsCategoryOptions"),
};

export const NewsCategoriesApiClient =
  createAuthenticatedZodiosClient(NewsCategoriesApiEndpoints);
export const NewsCategoriesApiHooks = new ZodiosHooks(
  "news-categories",
  NewsCategoriesApiClient,
);

const newsCategoryIdSchema = z.string().regex(/^\d+$/, "Expected numeric id");

export function normalizeNewsCategoryListQuery(
  query: Partial<NewsCategoryListQuery> = {},
): NewsCategoryListQuery {
  return {
    page: query.page ?? 1,
    pageSize: query.pageSize ?? 20,
    sortBy: query.sortBy ?? "createdAt",
    sortOrder: query.sortOrder ?? "desc",
    ...(query.q ? { q: query.q } : {}),
    ...(query.status === undefined ? {} : { status: query.status }),
  };
}

export function useNewsCategoryList(query: Partial<NewsCategoryListQuery> = {}) {
  const normalizedQuery = useMemo(
    () => normalizeNewsCategoryListQuery(query),
    [
      query.page,
      query.pageSize,
      query.q,
      query.sortBy,
      query.sortOrder,
      query.status,
    ],
  );

  return NewsCategoriesApiHooks.useListNewsCategories(
    { queries: normalizedQuery },
    { keepPreviousData: false },
  );
}

export function useNewsCategoryDetail(id: string | undefined) {
  const parsedId = id ? newsCategoryIdSchema.safeParse(id) : undefined;
  const categoryId = parsedId?.success ? parsedId.data : undefined;

  return NewsCategoriesApiHooks.useGetNewsCategory(
    { params: { id: categoryId ?? "0" } },
    { enabled: Boolean(categoryId) },
  );
}

export function useNewsCategoryOptions(pageSize = 100) {
  return NewsCategoriesApiHooks.useListNewsCategoryOptions(
    {
      queries: normalizeNewsCategoryListQuery({
        pageSize,
        sortBy: "name",
        sortOrder: "asc",
      }),
    },
    { staleTime: 1000 * 60 * 5 },
  );
}

export function useCreateNewsCategory() {
  return NewsCategoriesApiHooks.useCreateNewsCategory();
}

export function useUpdateNewsCategory(id: string) {
  return NewsCategoriesApiHooks.useUpdateNewsCategory({ params: { id } });
}

export function useDeleteNewsCategory(id: string) {
  return NewsCategoriesApiHooks.useDeleteNewsCategory({ params: { id } });
}

function isNewsCategoryQueryPath(queryKey: QueryKey, path: string) {
  const firstKey = queryKey[0];
  return Boolean(
    firstKey &&
      typeof firstKey === "object" &&
      "api" in firstKey &&
      firstKey.api === "news-categories" &&
      "path" in firstKey &&
      firstKey.path === path,
  );
}

export function isNewsCategoryListQuery(query: Query) {
  return isNewsCategoryQueryPath(query.queryKey, "/api/v1/admin/news/categories");
}

export async function refreshNewsCategoryLists(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ predicate: isNewsCategoryListQuery });
}

export async function refreshAfterNewsCategoryMutation(
  queryClient: QueryClient,
  options: { categoryId?: string; removeDetail?: boolean } = {},
) {
  if (options.categoryId) {
    if (options.removeDetail) {
      queryClient.removeQueries({
        queryKey: newsCategoriesKeys.detail(options.categoryId),
      });
    } else {
      await queryClient.invalidateQueries({
        queryKey: newsCategoriesKeys.detail(options.categoryId),
      });
    }
  }

  await Promise.all([refreshNewsCategoryLists(queryClient), queryClient.invalidateQueries({ queryKey: newsCategoriesKeys.options() })]);
}
