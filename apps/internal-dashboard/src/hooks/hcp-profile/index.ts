import { useQueryClient } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import {
  submitHcpProfileRequestSchema,
  updateHcpProfileRequestSchema,
} from "@repo/shared-schema";
import type {
  SubmitHcpProfileRequest,
  UpdateHcpProfileRequest,
} from "@repo/shared-schema";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { authKeys } from "../useAuth";
import { HcpProfileApiEndpoints } from "./endpoints";

export const HcpProfileApiClient = createAuthenticatedZodiosClient(
  HcpProfileApiEndpoints,
);
export const HcpProfileApiHooks = new ZodiosHooks(
  "hcp-profile",
  HcpProfileApiClient,
);

export function useHcpProfile() {
  return HcpProfileApiHooks.useGetHcpProfile(undefined, {
    keepPreviousData: true,
  });
}

export function useSubmitHcpProfile() {
  const queryClient = useQueryClient();
  const mutation = HcpProfileApiHooks.useSubmitHcpProfile(undefined, {
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries(
          HcpProfileApiHooks.getKeyByAlias("getHcpProfile"),
        ),
        queryClient.invalidateQueries({ queryKey: authKeys.me }),
      ]);
    },
  });

  return {
    ...mutation,
    submit: (values: SubmitHcpProfileRequest) =>
      mutation.mutateAsync(submitHcpProfileRequestSchema.parse(values)),
  };
}

export function useUpdateHcpProfile() {
  const queryClient = useQueryClient();
  const mutation = HcpProfileApiHooks.useUpdateHcpProfile(undefined, {
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries(
          HcpProfileApiHooks.getKeyByAlias("getHcpProfile"),
        ),
        // The header greeting reads the signed-in user's name.
        queryClient.invalidateQueries({ queryKey: authKeys.me }),
      ]);
    },
  });

  return {
    ...mutation,
    update: (values: UpdateHcpProfileRequest) =>
      mutation.mutateAsync(updateHcpProfileRequestSchema.parse(values)),
  };
}
