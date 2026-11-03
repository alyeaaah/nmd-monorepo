import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import type {
  DecideHcpRequest,
  HcpRequestListQuery,
} from "@repo/shared-schema";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { HcpRequestsApiEndpoints } from "./endpoints";

export const HcpRequestsApiClient = createAuthenticatedZodiosClient(
  HcpRequestsApiEndpoints,
);
export const HcpRequestsApiHooks = new ZodiosHooks(
  "hcp-requests",
  HcpRequestsApiClient,
);

export function useHcpRequestList(query: Partial<HcpRequestListQuery> = {}) {
  const normalizedQuery = useMemo<HcpRequestListQuery>(
    () => ({
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
      ...(query.q ? { q: query.q } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.createdFrom ? { createdFrom: query.createdFrom } : {}),
    }),
    [query.page, query.pageSize, query.q, query.status, query.createdFrom],
  );

  return HcpRequestsApiHooks.useListHcpRequests(
    { queries: normalizedQuery },
    { keepPreviousData: false },
  );
}

export function useHcpRequestDetail(id?: string) {
  return HcpRequestsApiHooks.useGetHcpRequest(
    { params: { id: id ?? "00000000-0000-0000-0000-000000000000" } },
    { enabled: Boolean(id) },
  );
}

export function useHcpRequestCounter(enabled = true) {
  return HcpRequestsApiHooks.useGetHcpRequestCounter(undefined, {
    enabled,
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
}

export function useDecideHcpRequest(id: string) {
  const queryClient = useQueryClient();
  const mutation = HcpRequestsApiHooks.useDecideHcpRequest(
    { params: { id } },
    {
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries(
            HcpRequestsApiHooks.getKeyByAlias("listHcpRequests"),
          ),
          queryClient.invalidateQueries(
            HcpRequestsApiHooks.getKeyByAlias("getHcpRequest", {
              params: { id },
            }),
          ),
          queryClient.invalidateQueries(
            HcpRequestsApiHooks.getKeyByAlias("getHcpRequestCounter"),
          ),
        ]);
      },
    },
  );

  return {
    ...mutation,
    decide: (values: DecideHcpRequest) => mutation.mutateAsync(values),
  };
}
