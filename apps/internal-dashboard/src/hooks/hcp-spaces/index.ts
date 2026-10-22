import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import type { HcpSpaceListQuery, HcpSpacePostQuery } from "@repo/shared-schema";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { HcpSpacesApiEndpoints } from "./endpoints";

export const HcpSpacesApiClient = createAuthenticatedZodiosClient(
  HcpSpacesApiEndpoints,
);
const hooks = new ZodiosHooks("hcp-spaces", HcpSpacesApiClient);

export function useHcpSpaceList(query: HcpSpaceListQuery) {
  return hooks.useListHcpSpaces(
    { queries: query },
    { keepPreviousData: true, meta: { showGlobalLoading: false } },
  );
}

export function useJoinHcpSpace(id: string) {
  const queryClient = useQueryClient();
  return hooks.useJoinHcpSpace(
    { params: { id } },
    {
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries(hooks.getKeyByAlias("listHcpSpaces")),
          queryClient.invalidateQueries(["hcp-space-detail", id]),
          queryClient.invalidateQueries(["hcp-space-posts", id]),
        ]);
      },
    },
  );
}

export function useHcpSpaceDetail(id: string) {
  return useQuery({
    queryKey: ["hcp-space-detail", id],
    queryFn: () => HcpSpacesApiClient.getHcpSpace({ params: { id } }),
    enabled: Boolean(id),
    retry: false,
  });
}
export function useHcpSpacePosts(
  id: string,
  query: HcpSpacePostQuery,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["hcp-space-posts", id, query],
    queryFn: () =>
      HcpSpacesApiClient.listHcpSpacePosts({ params: { id }, queries: query }),
    enabled: Boolean(id) && enabled,
    retry: false,
  });
}
