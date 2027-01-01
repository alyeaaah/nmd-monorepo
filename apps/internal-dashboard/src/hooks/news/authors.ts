import { useQuery } from "@tanstack/react-query";
import { newsAuthorsApi, type NewsAuthorListQuery } from "@repo/shared-schema";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";

export const NewsAuthorsClient = createAuthenticatedZodiosClient(newsAuthorsApi);
export const authorKeys = {
  all: ["news-author-profiles"] as const,
  list: (userId: string, query: NewsAuthorListQuery) => [...authorKeys.all, userId, query] as const,
};
export function useNewsAuthors(userId: string, query: NewsAuthorListQuery, enabled = true) {
  return useQuery(authorKeys.list(userId,query), () => NewsAuthorsClient.listNewsAuthors({ queries: query, timeout:15000 }), {
    enabled: Boolean(userId) && enabled, retry: false, keepPreviousData: false, refetchOnWindowFocus: true,
  });
}
