import { Zodios, type ZodiosEndpointDefinitions, type ZodiosInstance } from "@zodios/core";
import { clearSessionHint } from "@repo/ui/auth";
import { env } from "../config/env";
import { clearProtectedQueryCaches, queryClient } from "./queryClient";
import { publicLoginUrl } from "./authRedirect";

const authMeQueryKey = ["auth", "me"] as const;
// A 403 may mean the user's permissions changed: refresh /me (and drop cached
// protected data) at most once per window. Resetting this on every successful
// response let a page with one persistently-forbidden query loop forever
// (clear caches -> refetch -> 403 -> clear caches ...).
const FORBIDDEN_REFRESH_WINDOW_MS = 30_000;
let lastForbiddenRefreshAt = 0;

export function createAuthenticatedZodiosClient<const Api extends ZodiosEndpointDefinitions>(
  api: Api
) {
  const client = new Zodios(env.API_URL, api as ZodiosEndpointDefinitions, {
    validate: true
  }) as unknown as ZodiosInstance<Api>;

  // The session is an HttpOnly cookie set by the API; the browser attaches it.
  client.axios.defaults.withCredentials = true;

  client.axios.interceptors.response.use(
    (response) => response,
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
        Date.now() - lastForbiddenRefreshAt > FORBIDDEN_REFRESH_WINDOW_MS
      ) {
        lastForbiddenRefreshAt = Date.now();
        void queryClient.invalidateQueries({ queryKey: authMeQueryKey });
        clearProtectedQueryCaches();
      }

      return Promise.reject(error);
    }
  );

  return client;
}
