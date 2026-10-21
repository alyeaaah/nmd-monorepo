import { useQueryClient } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import type {
  DecideSpaceMember,
  InviteSpaceMembers,
  RemoveSpaceMember,
  SpaceCandidateQuery,
  SpaceInput,
  SpaceListQuery,
  SpaceMemberListQuery,
} from "@repo/shared-schema";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { SpacesApiEndpoints } from "./endpoints";

export const SpacesApiClient =
  createAuthenticatedZodiosClient(SpacesApiEndpoints);
export const SpacesApiHooks = new ZodiosHooks("spaces", SpacesApiClient);

export const spaceKeys = {
  lists: () => SpacesApiHooks.getKeyByAlias("listSpaces"),
  detail: (id: string) =>
    SpacesApiHooks.getKeyByAlias("getSpace", { params: { id } }),
  members: (id: string) =>
    SpacesApiHooks.getKeyByAlias("listSpaceMembers", { params: { id } }),
  member: (id: string, membershipId: string) =>
    SpacesApiHooks.getKeyByAlias("getSpaceMember", {
      params: { id, membershipId },
    }),
  candidates: (id: string) =>
    SpacesApiHooks.getKeyByAlias("listSpaceCandidates", { params: { id } }),
};

export function useSpaceList(query: SpaceListQuery) {
  return SpacesApiHooks.useListSpaces(
    { queries: query },
    { keepPreviousData: true },
  );
}
export function useSpace(id?: string) {
  return SpacesApiHooks.useGetSpace(
    { params: { id: id ?? "00000000-0000-0000-0000-000000000000" } },
    { enabled: Boolean(id) },
  );
}
export function useSpaceMembers(
  id: string,
  query: SpaceMemberListQuery,
  enabled = true,
) {
  return SpacesApiHooks.useListSpaceMembers(
    { params: { id }, queries: query },
    { enabled: Boolean(id) && enabled, keepPreviousData: true },
  );
}
export function useSpaceMember(id?: string, membershipId?: string) {
  return SpacesApiHooks.useGetSpaceMember(
    {
      params: {
        id: id ?? "00000000-0000-0000-0000-000000000000",
        membershipId:
          membershipId ?? "00000000-0000-0000-0000-000000000000",
      },
    },
    { enabled: Boolean(id && membershipId) },
  );
}
export function useSpaceCandidates(
  id: string,
  query: SpaceCandidateQuery,
  enabled = true,
) {
  return SpacesApiHooks.useListSpaceCandidates(
    { params: { id }, queries: query },
    { enabled: Boolean(id) && enabled, keepPreviousData: true },
  );
}

function useRefreshSpace(id?: string) {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries(spaceKeys.lists());
    if (id) {
      await Promise.all([
        queryClient.invalidateQueries(spaceKeys.detail(id)),
        queryClient.invalidateQueries(spaceKeys.members(id)),
        queryClient.invalidateQueries(spaceKeys.candidates(id)),
      ]);
    }
  };
}

export function useCreateSpace() {
  const refresh = useRefreshSpace();
  const mutation = SpacesApiHooks.useCreateSpace(undefined, {
    onSuccess: refresh,
  });
  return {
    ...mutation,
    submit: (input: SpaceInput) => mutation.mutateAsync(input),
  };
}
export function useUpdateSpace(id: string) {
  const refresh = useRefreshSpace(id);
  const mutation = SpacesApiHooks.useUpdateSpace(
    { params: { id } },
    { onSuccess: refresh },
  );
  return {
    ...mutation,
    submit: (input: SpaceInput) => mutation.mutateAsync(input),
  };
}
export function useDeleteSpace(id: string) {
  const refresh = useRefreshSpace();
  return SpacesApiHooks.useDeleteSpace(
    { params: { id } },
    { onSuccess: refresh },
  );
}
export function useInviteSpaceMembers(id: string) {
  const refresh = useRefreshSpace(id);
  const mutation = SpacesApiHooks.useInviteSpaceMembers(
    { params: { id } },
    { onSuccess: refresh },
  );
  return {
    ...mutation,
    submit: (input: InviteSpaceMembers) => mutation.mutateAsync(input),
  };
}
export function useDecideSpaceMember(id: string, membershipId: string) {
  const refresh = useRefreshSpace(id);
  const mutation = SpacesApiHooks.useDecideSpaceMember(
    { params: { id, membershipId } },
    { onSuccess: refresh },
  );
  return {
    ...mutation,
    submit: (input: DecideSpaceMember) => mutation.mutateAsync(input),
  };
}
export function useRemoveSpaceMember(id: string, membershipId: string) {
  const refresh = useRefreshSpace(id);
  const mutation = SpacesApiHooks.useRemoveSpaceMember(
    { params: { id, membershipId } },
    { onSuccess: refresh },
  );
  return {
    ...mutation,
    submit: (input: RemoveSpaceMember = {}) => mutation.mutateAsync(input),
  };
}
