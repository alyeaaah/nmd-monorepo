import { Zodios, type ZodiosEndpointDefinitions, type ZodiosInstance } from "@zodios/core";
import { clearSessionHint } from "@repo/ui/auth";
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

  // The session is an HttpOnly cookie set by the API; the browser attaches it.
  client.axios.defaults.withCredentials = true;

  client.axios.interceptors.response.use(
    (response) => {
      didRefreshAfterForbidden = false;
      return response;
    },
    (error) => {
      if (error?.response?.status === 401) {
        clearSessionHint();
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
