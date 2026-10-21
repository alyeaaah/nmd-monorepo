import { useQueryClient } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import type { HcpSpaceListQuery } from "@repo/shared-schema";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { HcpSpacesApiEndpoints } from "./endpoints";

const client = createAuthenticatedZodiosClient(HcpSpacesApiEndpoints);
const hooks = new ZodiosHooks("hcp-spaces", client);

export function useHcpSpaceList(query: HcpSpaceListQuery) {
  return hooks.useListHcpSpaces(
    { queries: query },
    { keepPreviousData: true },
  );
}

export function useJoinHcpSpace(id: string) {
  const queryClient = useQueryClient();
  return hooks.useJoinHcpSpace(
    { params: { id } },
    { onSuccess: () => queryClient.invalidateQueries(hooks.getKeyByAlias("listHcpSpaces")) },
  );
}
