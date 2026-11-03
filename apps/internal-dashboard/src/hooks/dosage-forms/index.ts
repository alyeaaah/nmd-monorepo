import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import type { CreateDosageFormRequest } from "@repo/shared-schema";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { DosageFormApiEndpoints } from "./endpoints";

export const DosageFormApiClient = createAuthenticatedZodiosClient(
  DosageFormApiEndpoints,
);
export const DosageFormApiHooks = new ZodiosHooks(
  "dosage-forms",
  DosageFormApiClient,
);

const listKey = () => DosageFormApiHooks.getKeyByAlias("listDosageForms");

/** Every dosage form, A-Z (the API does not paginate this list). */
export function useDosageForms() {
  return DosageFormApiHooks.useListDosageForms(undefined, {
    staleTime: 60_000,
  });
}

export function useCreateDosageForm() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateDosageFormRequest) =>
      (await DosageFormApiClient.createDosageForm(input)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKey() }),
  });
}

export function useDeleteDosageForm() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      (await DosageFormApiClient.deleteDosageForm(undefined, { params: { id } }))
        .data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKey() }),
  });
}
