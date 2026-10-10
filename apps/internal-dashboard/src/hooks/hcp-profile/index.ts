import { useQueryClient } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import { submitHcpProfileRequestSchema } from "@repo/shared-schema/v1";
import type { SubmitHcpProfileRequest } from "@repo/shared-schema/v1";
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
