import { createContext, createElement, useContext, type ReactNode } from "react";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { catalogVisibilityResponseSchema } from "@repo/shared-schema";
import { env } from "../../config/env";

import { catalogVisibilityKey } from "../../lib/catalogVisibilityKey";
export { catalogVisibilityKey };

export async function readCatalogVisibility(signal?: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) abort();
  const timeout = window.setTimeout(abort, 4000);
  try {
    const response = await fetch(new URL("/api/v1/public/catalog-settings", env.API_URL), {
      cache: "no-store",
      credentials: "omit",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error("Catalog visibility unavailable");
    return catalogVisibilityResponseSchema.parse(await response.json()).data;
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

/** One shared observer cache for all authorized dashboard routes. Fail closed
 * on an unavailable result; a routine successful refetch does not flicker. */
type Visibility = UseQueryResult<{ showProducts: boolean }, Error> & { visible: boolean };
const VisibilityContext = createContext<Visibility | null>(null);
export function CatalogVisibilityProvider({ children }: { children: ReactNode }) {
  const query = useQuery<{ showProducts: boolean }, Error>({
    queryKey: catalogVisibilityKey,
    queryFn: ({ signal }) => readCatalogVisibility(signal),
    staleTime: 0,
    retry: false,
    refetchInterval: 5000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
  });
  const value = { ...query, visible: query.isSuccess && query.data?.showProducts === true };
  return createElement(VisibilityContext.Provider, { value }, children);
}

export function useCatalogVisibility(): Visibility {
  const value = useContext(VisibilityContext);
  if (!value) throw new Error("Catalog visibility must be used within the authenticated dashboard.");
  return value;
}
