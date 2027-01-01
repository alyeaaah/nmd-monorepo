import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { editorialMediaApi, type EditorialMediaMetadata, type EditorialMediaSearch } from "@repo/shared-schema/v1";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";

const client = createAuthenticatedZodiosClient(editorialMediaApi);
export const editorialMediaKeys = {
  all: ["editorial-media"] as const,
  list: (query: EditorialMediaSearch) => ["editorial-media", "list", query] as const,
  detail: (id: string) => ["editorial-media", "detail", id] as const,
  usage: (id: string, cursor?: string) => ["editorial-media", "usage", id, cursor] as const,
};

export function useEditorialMedia(query: EditorialMediaSearch, enabled = true) {
  return useQuery({
    queryKey: editorialMediaKeys.list(query),
    queryFn: () => client.listEditorialMedia({ queries: query }),
    enabled,
    retry: false,
    staleTime: 0,
  });
}

export function useEditorialMediaDetail(id: string, enabled: boolean) {
  return useQuery({
    queryKey: editorialMediaKeys.detail(id),
    queryFn: async () => (await client.getEditorialMedia({ params: { id } })).data,
    enabled,
    retry: false,
  });
}

export function useEditorialMediaUsage(id: string, cursor: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: editorialMediaKeys.usage(id, cursor),
    queryFn: () => client.getEditorialMediaUsage({ params: { id }, queries: { cursor, limit: 20 } }),
    enabled,
    retry: false,
  });
}

export function useEditorialMediaActions(id: string) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: editorialMediaKeys.all });
  const update = useMutation({
    mutationFn: (body: EditorialMediaMetadata) => client.updateEditorialMedia(body, { params: { id } }),
    onSettled: refresh,
    retry: false,
  });
  const remove = useMutation({
    mutationFn: () => client.deleteEditorialMedia(undefined, { params: { id } }),
    onSettled: refresh,
    retry: false,
  });
  return { update, remove };
}
