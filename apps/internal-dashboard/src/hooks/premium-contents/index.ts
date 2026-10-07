import { useMemo } from "react";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import type { PremiumContentListQuery } from "@repo/shared-schema/v1";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { PremiumContentApiEndpoints } from "./endpoints";

export const PremiumContentApiClient = createAuthenticatedZodiosClient(
  PremiumContentApiEndpoints,
);
export const PremiumContentApiHooks = new ZodiosHooks(
  "premium-contents",
  PremiumContentApiClient,
);

export const premiumContentKeys = {
  all: [{ api: "premium-contents" }] as const,
  lists: () => PremiumContentApiHooks.getKeyByAlias("listPremiumContents"),
  list: (query: PremiumContentListQuery) =>
    PremiumContentApiHooks.getKeyByAlias("listPremiumContents", {
      queries: query,
    }),
  detail: (id: string) =>
    PremiumContentApiHooks.getKeyByAlias("getPremiumContent", {
      params: { id },
    }),
};

export function normalizePremiumContentListQuery(
  query: Partial<PremiumContentListQuery> = {},
): PremiumContentListQuery {
  return {
    page: query.page ?? 1,
    pageSize: query.pageSize ?? 20,
    sortBy: query.sortBy ?? "createdAt",
    sortOrder: query.sortOrder ?? "desc",
    ...(query.q ? { q: query.q } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(query.publicationStatus
      ? { publicationStatus: query.publicationStatus }
      : {}),
  };
}

export function usePremiumContentList(
  query: Partial<PremiumContentListQuery> = {},
) {
  const normalizedQuery = useMemo(
    () => normalizePremiumContentListQuery(query),
    [
      query.page,
      query.pageSize,
      query.q,
      query.type,
      query.publicationStatus,
      query.sortBy,
      query.sortOrder,
    ],
  );

  return PremiumContentApiHooks.useListPremiumContents(
    { queries: normalizedQuery },
    { keepPreviousData: false },
  );
}

export function usePremiumContentDetail(id?: string) {
  return PremiumContentApiHooks.useGetPremiumContent(
    { params: { id: id ?? "0" } },
    { enabled: Boolean(id) },
  );
}

export function useCreatePremiumContent() {
  return PremiumContentApiHooks.useCreatePremiumContent();
}

export function useUpdatePremiumContent(id: string) {
  return PremiumContentApiHooks.useUpdatePremiumContent({ params: { id } });
}

export function usePublishPremiumContent(id: string) {
  return PremiumContentApiHooks.usePublishPremiumContent({ params: { id } });
}

export function useDeletePremiumContent(id: string) {
  return PremiumContentApiHooks.useDeletePremiumContent({ params: { id } });
}

function isPremiumContentQueryPath(queryKey: QueryKey, path: string) {
  const firstKey = queryKey[0];
  return Boolean(
    firstKey &&
      typeof firstKey === "object" &&
      "api" in firstKey &&
      firstKey.api === "premium-contents" &&
      "path" in firstKey &&
      firstKey.path === path,
  );
}

export function isPremiumContentListQuery(query: Query) {
  return isPremiumContentQueryPath(
    query.queryKey,
    "/api/v1/admin/premium-contents",
  );
}

export async function refreshPremiumContentLists(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ predicate: isPremiumContentListQuery });
}

export async function refreshAfterPremiumContentMutation(
  queryClient: QueryClient,
  options: { premiumContentId?: string; removeDetail?: boolean } = {},
) {
  if (options.premiumContentId) {
    if (options.removeDetail) {
      queryClient.removeQueries({
        queryKey: premiumContentKeys.detail(options.premiumContentId),
      });
    } else {
      await queryClient.invalidateQueries({
        queryKey: premiumContentKeys.detail(options.premiumContentId),
      });
    }
  }

  await refreshPremiumContentLists(queryClient);
}
