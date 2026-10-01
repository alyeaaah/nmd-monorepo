import { Zodios, type ZodiosEndpointDefinitions, type ZodiosInstance } from "@zodios/core";
import { clearSessionToken, getSessionToken } from "@repo/ui/auth";
import { env } from "../config/env";
import { clearProtectedQueryCaches, queryClient } from "./queryClient";
import { publicLoginUrl } from "./authRedirect";

const authMeQueryKey = ["auth", "me"] as const;
let didRefreshAfterForbidden = false;

export function createAuthenticatedZodiosClient<const Api extends ZodiosEndpointDefinitions>(
  api: Api
) {
  const client = new Zodios(env.API_URL, api as ZodiosEndpointDefinitions, {
    validate: true
  }) as unknown as ZodiosInstance<Api>;

  client.axios.interceptors.request.use((config) => {
    const token = getSessionToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  client.axios.interceptors.response.use(
    (response) => {
      didRefreshAfterForbidden = false;
      return response;
    },
    (error) => {
      if (error?.response?.status === 401) {
        clearSessionToken();
        queryClient.clear();
        window.location.replace(publicLoginUrl());
        return Promise.reject(error);
      }

      if (
        error?.response?.status === 403 &&
        error?.config?.url !== "/api/v1/auth/me" &&
        !didRefreshAfterForbidden
      ) {
        didRefreshAfterForbidden = true;
        void queryClient.invalidateQueries({ queryKey: authMeQueryKey });
        clearProtectedQueryCaches();
      }

      return Promise.reject(error);
    }
  );

  return client;
}
