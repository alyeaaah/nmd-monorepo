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
  /** Share-link previews of premium content (title, description, thumbnail). */
  premiumContents: "premium-contents",
  /** Share-link previews of space posts (post title, space name, cover). */
  spaces: "spaces",
} as const;

export type PublicCacheTag = (typeof PUBLIC_CACHE_TAGS)[keyof typeof PUBLIC_CACHE_TAGS];

let warnedMissingSecret = false;

export async function revalidatePublicSite(tags: readonly PublicCacheTag[]) {
  if (!env.PUBLIC_SITE_REVALIDATE_SECRET) {
    if (!warnedMissingSecret && env.NODE_ENV === "production") {
      warnedMissingSecret = true;
      console.warn(
        JSON.stringify({
          level: "warn",
          message: "PUBLIC_SITE_REVALIDATE_SECRET not set: public site serves cached content until its TTL",
        }),
      );
    }
    return;
  }

  try {
    const response = await fetch(new URL("/api/revalidate", env.PUBLIC_SITE_URL), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-revalidate-secret": env.PUBLIC_SITE_REVALIDATE_SECRET,
      },
      body: JSON.stringify({ tags }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch (error) {
    // Never fail the admin write: content still refreshes at the page TTL.
    console.error(
      JSON.stringify({
        level: "error",
        message: "public site revalidation failed",
        tags,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }
}

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Router-level middleware: after any successful write under the mounted path,
 * revalidate the given public-site tags. Runs after the response is sent;
 * `waitUntil` keeps the Vercel function alive until the call completes.
 */
export function revalidatePublicOnWrite(...tags: PublicCacheTag[]) {
  return function revalidateMiddleware(req: Request, res: Response, next: NextFunction) {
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
