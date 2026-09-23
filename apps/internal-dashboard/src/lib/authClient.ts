import { Zodios } from "@zodios/core";
import { authApi } from "@repo/shared-schema/v1/auth";
import { getSessionToken } from "@repo/ui";
import { env } from "../config/env";

export const authClient = new Zodios(env.VITE_API_URL, authApi);

authClient.axios.interceptors.request.use((config) => {
  const token = getSessionToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
