import "server-only";
import { cache } from "react";
import { unstable_noStore as noStore } from "next/cache";
import { catalogVisibilityResponseSchema } from "@repo/shared-schema";
import { clientEnv } from "@/config/env";
import { publicApiRequest } from "./serverApiRequest";

// Per-render memoization, never reuse a previously true setting on upstream
// failure. A fresh read also prevents Full Route Cache from retaining an
// enabled page; other explicitly tagged news/data fetches remain cached.
export const getCatalogVisibility = cache(async (): Promise<boolean> => {
  noStore();
  try {
    const url = new URL("/api/v1/public/catalog-settings", process.env.API_UPSTREAM_URL?.trim() || clientEnv.API_URL);
    const response = await fetch(url, {
      cache: "no-store", ...publicApiRequest(url),
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return false;
    const parsed = catalogVisibilityResponseSchema.safeParse(await response.json());
    return parsed.success && parsed.data.data.showProducts;
  } catch {
    return false;
  }
});
