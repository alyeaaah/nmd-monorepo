import { useMemo } from "react";
import { useQuery, type Query, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import { newsWithdrawalEndpoint, newsSuggestionApi, newsSchedulingApi, newsBreakingPlacementApi, type NewsListQuery } from "@repo/shared-schema/v1";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { editorialMediaKeys } from "../media/editorial";
import { NewsApiEndpoints } from "./endpoints";

export const NewsApiClient = createAuthenticatedZodiosClient(NewsApiEndpoints);
// Separate explicit publication-action client keeps draft-save and withdrawal
// contracts distinct and avoids expanding the large list/detail hook tuple.
export const NewsSuggestionApiClient = createAuthenticatedZodiosClient(newsSuggestionApi);
export const NewsSchedulingApiClient = createAuthenticatedZodiosClient(newsSchedulingApi);
export const NewsBreakingPlacementApiClient = createAuthenticatedZodiosClient(newsBreakingPlacementApi);
export const newsScheduleKey = (id: string, userId: string) => ["news-schedule", userId, id] as const;
export function useNewsSchedule(id: string | undefined, userId: string | undefined) {
  return useQuery(newsScheduleKey(id ?? "", userId ?? ""), () => NewsSchedulingApiClient.getNewsSchedule({ params: { id: id! }, timeout: 15000 }), { enabled: Boolean(id && userId), retry: false, refetchOnWindowFocus: true, refetchInterval: 30000 });
}
export const NewsWithdrawalApiClient = createAuthenticatedZodiosClient([newsWithdrawalEndpoint]);
export const NewsApiHooks = new ZodiosHooks("news", NewsApiClient);

export const newsKeys = {
  all: [{ api: "news" }] as const,
  lead: () => NewsApiHooks.getKeyByAlias("getHomepageLead"),
  candidates: () => NewsApiHooks.getKeyByAlias("listLeadCandidates"),
  lists: () => NewsApiHooks.getKeyByAlias("listNews"),
  list: (query: NewsListQuery) =>
    NewsApiHooks.getKeyByAlias("listNews", { queries: query }),
  detail: (id: string) =>
    NewsApiHooks.getKeyByAlias("getNews", { params: { id } }),
};

export function normalizeNewsListQuery(
  query: Partial<NewsListQuery> = {},
): NewsListQuery {
  return {
    page: query.page ?? 1,
    pageSize: query.pageSize ?? 20,
    sortBy: query.sortBy ?? "createdAt",
    sortOrder: query.sortOrder ?? "desc",
    ...(query.q ? { q: query.q } : {}),
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.reviewState ? { reviewState: query.reviewState } : {}),
    ...(query.publicationStatus
      ? { publicationStatus: query.publicationStatus }
      : {}),
    ...(query.createdFrom ? { createdFrom: query.createdFrom } : {}),
  };
}

export function useNewsList(query: Partial<NewsListQuery> = {}) {
  const normalizedQuery = useMemo(
    () => normalizeNewsListQuery(query),
    [
      query.page,
      query.pageSize,
      query.q,
      query.reviewState,
      query.categoryId,
      query.publicationStatus,
      query.createdFrom,
      query.sortBy,
      query.sortOrder,
    ],
  );

  return NewsApiHooks.useListNews(
    { queries: normalizedQuery },
    { keepPreviousData: false },
  );
}

export function useNewsDetail(id?: string) {
  return NewsApiHooks.useGetNews(
    { params: { id: id ?? "0" } },
    { enabled: Boolean(id) },
  );
}

export function useCreateNews() {
  return NewsApiHooks.useCreateNews();
}

export function useUpdateNews(id: string) {
  return NewsApiHooks.useUpdateNews({ params: { id } });
}

export function usePublishNews(id: string) {
  return NewsApiHooks.usePublishNews({ params: { id } });
}

export function useDeleteNews(id: string, expectedRevisionVersion?: number) {
  return NewsApiHooks.useDeleteNews({ params: { id }, queries: { expectedRevisionVersion } });
}

function isNewsQueryPath(queryKey: QueryKey, path: string) {
  const firstKey = queryKey[0];
  return Boolean(
    firstKey &&
    typeof firstKey === "object" &&
    "api" in firstKey &&
    firstKey.api === "news" &&
    "path" in firstKey &&
    firstKey.path === path,
  );
}

export function isNewsListQuery(query: Query) {
  return isNewsQueryPath(query.queryKey, "/api/v1/admin/news");
}

export async function refreshNewsLists(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ predicate: isNewsListQuery });
}

export async function refreshAfterNewsMutation(
  queryClient: QueryClient,
  options: { newsId?: string; removeDetail?: boolean } = {},
) {
  if (options.newsId) {
    if (options.removeDetail) {
      queryClient.removeQueries({ queryKey: newsKeys.detail(options.newsId) });
    } else {
      await queryClient.invalidateQueries({
        queryKey: newsKeys.detail(options.newsId),
      });
    }
  }

  await Promise.all([queryClient.invalidateQueries({ queryKey: editorialMediaKeys.all }), refreshNewsLists(queryClient), queryClient.invalidateQueries({ queryKey: newsKeys.lead() }), queryClient.invalidateQueries({ queryKey: newsKeys.candidates() })]);
}
