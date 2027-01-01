import type { NextFunction, Request, Response } from "express";
import { waitUntil } from "@vercel/functions";
import { env } from "../config/env";

/**
 * Cache tags shared with apps/public-site (src/lib/publicApi.ts). Tags are
 * deliberately coarse: content volume is small and pages re-render lazily on
 * their next visit, so "anything about news changed" is the right granularity.
 */
export const PUBLIC_CACHE_TAGS = {
  news: "news",
  products: "products",
} as const;

export type PublicCacheTag =
  (typeof PUBLIC_CACHE_TAGS)[keyof typeof PUBLIC_CACHE_TAGS];

export type PublicCacheRefresh = "not_configured" | "revalidated" | "failed";

/**
 * An empty tag list is an authenticated, non-mutating readiness check.
 * Avoid following redirects (the shared secret must never leave its origin).
 * One bounded request per committed write; failures can be retried explicitly
 * with cache:refresh without replaying the editorial transaction.
 */
async function requestRefresh(
  tags: readonly PublicCacheTag[],
  checkOnly: boolean,
): Promise<PublicCacheRefresh> {
  if (!env.REVALIDATE_SECRET || env.REVALIDATE_SECRET.length < 32) {
    console.warn(
      JSON.stringify({
        level: "warn",
        event: "public_cache_refresh",
        outcome: "not_configured",
        operation: checkOnly ? "check" : "refresh",
        tags,
      }),
    );
    return "not_configured";
  }

  const failed = (
    reason: "rejected" | "timeout" | "transport" | "unexpected_ack",
    status?: number,
  ): PublicCacheRefresh => {
    // Do not log the response body, error string, URL or secret.
    console.error(
      JSON.stringify({
        level: "error",
        event: "public_cache_refresh",
        outcome: "failed",
        operation: checkOnly ? "check" : "refresh",
        tags,
        reason,
        ...(status === undefined ? {} : { status }),
      }),
    );
    return "failed";
  };

  const signal = AbortSignal.timeout(5_000);
  try {
    const protectedUpstream = Boolean(env.REVALIDATE_UPSTREAM_URL || env.REVALIDATE_VERCEL_BYPASS_SECRET);
    // Fail closed even if configuration was modified by runtime/test code.
    if (protectedUpstream && (env.REVALIDATE_UPSTREAM_URL !== "https://nmdc-staging-public.vercel.app" ||
        env.PUBLIC_SITE_URL !== "https://staging.nmdc-feed.id" || !env.REVALIDATE_VERCEL_BYPASS_SECRET)) {
      return failed("transport");
    }
    const response = await fetch(
      new URL("/api/revalidate", env.REVALIDATE_UPSTREAM_URL ?? env.PUBLIC_SITE_URL),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-revalidate-secret": env.REVALIDATE_SECRET,
          ...(protectedUpstream ? { "x-vercel-protection-bypass": env.REVALIDATE_VERCEL_BYPASS_SECRET! } : {}),
        },
        redirect: "error",
        body: JSON.stringify({ tags }),
        signal,
      },
    );
    if (!response.ok) return failed("rejected", response.status);
    // Readiness must prove that the configured origin understood the
    // authenticated contract, not just that an arbitrary 200 page exists.
    if (checkOnly) {
      let acknowledgement: unknown;
      try {
        acknowledgement = await response.json();
      } catch {
        return failed(signal.aborted ? "timeout" : "unexpected_ack");
      }
      const ack = acknowledgement as {
        revalidated?: { tags?: unknown; paths?: unknown };
      };
      if (
        !Array.isArray(ack?.revalidated?.tags) ||
        ack.revalidated.tags.length !== 0 ||
        !Array.isArray(ack?.revalidated?.paths) ||
        ack.revalidated.paths.length !== 0
      )
        return failed("unexpected_ack");
    }
    return "revalidated";
  } catch {
    return failed(signal.aborted ? "timeout" : "transport");
  }
}

export function revalidatePublicSite(tags: readonly PublicCacheTag[]) {
  return requestRefresh(tags, false);
}

/** Verifies matching secret and intended endpoint without invalidating data. */
export function checkPublicSiteRevalidation() {
  return requestRefresh([], true);
}

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Router-level middleware: after any successful write under the mounted path,
 * revalidate the given public-site tags. Runs after the response is sent;
 * `waitUntil` keeps the Vercel function alive until the call completes.
 */
export function revalidatePublicOnWrite(...tags: PublicCacheTag[]) {
  return function revalidateMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ) {
    if (WRITE_METHODS.has(req.method)) {
      res.once("finish", () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          waitUntil(revalidatePublicSite(tags));
        }
      });
    }
    next();
  };
}
