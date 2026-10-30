import "server-only";
import { cache } from "react";
import type { z } from "zod";
import {
  dataResponseSchema,
  newsCategoryListResponseSchema,
  newsDtoSchema,
  newsListResponseSchema,
  productCategoryListResponseSchema,
  productDtoSchema,
  productListResponseSchema,
  isPremiumContentShareSlug,
  parseSpacePostShareSlug,
  shareLinkApiPaths,
  shareLinkResponseSchema,
  publicJournalListResponseSchema,
  publicPremiumContentListResponseSchema,
  type ShareLinkDto,
} from "@repo/shared-schema";
import { clientEnv } from "@/config/env";

/**
 * Server-only access to the public API, cached in Next's Data Cache.
 *
 * Every fetch is tagged; the backend calls POST /api/revalidate with the same
 * tags after any admin write (apps/backend-api/src/lib/public-site-revalidation.ts),
 * so content updates appear within seconds while page views never touch the
 * API or database. FALLBACK_REVALIDATE_SECONDS only bounds staleness if a
 * revalidation call is ever lost.
 */
export const PUBLIC_CACHE_TAGS = {
  news: "news",
  products: "products",
  premiumContents: "premium-contents",
  journals: "journals",
  spaces: "spaces",
} as const;

const FALLBACK_REVALIDATE_SECONDS = 3600;

/**
 * Server-side calls go straight to the backend deployment when it is known
 * (API_UPSTREAM_URL), skipping the public site's own /api/v1 rewrite hop.
 */
const SERVER_API_URL =
  process.env.API_UPSTREAM_URL?.trim() || clientEnv.API_URL;

type Query = Record<string, string | number | undefined>;

async function publicGet<S extends z.ZodTypeAny>(
  path: string,
  schema: S,
  options: { tags: string[]; query?: Query; fresh?: boolean },
): Promise<z.infer<S> | null> {
  const url = new URL(path, SERVER_API_URL);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== "")
      url.searchParams.set(key, String(value));
  }

  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    ...(options.fresh
      ? { cache: "no-store" as const }
      : {
          next: { tags: options.tags, revalidate: FALLBACK_REVALIDATE_SECONDS },
        }),
  });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`GET ${url.pathname} failed with ${response.status}`);
  }

  const parsed = schema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error(
      `GET ${url.pathname} returned an unexpected shape: ${parsed.error.message}`,
    );
  }
  return parsed.data;
}

async function required<T>(
  promise: Promise<T | null>,
  what: string,
): Promise<T> {
  const value = await promise;
  if (value === null) throw new Error(`${what} endpoint returned 404`);
  return value;
}

export type ListQuery = {
  page: number;
  pageSize: number;
  q?: string;
  categoryId?: string;
};

/** Comma-separated product types, e.g. "external" or "internal,external". */
export type ProductTypeQuery = { type?: string };

/** HCP landing-page previews are fetched fresh on every request. */
export function getPublicJournals(query = { page: 1, pageSize: 3 }) {
  return required(
    publicGet("/api/v1/public/journals", publicJournalListResponseSchema, {
      tags: [],
      query,
      fresh: true,
    }),
    "journal previews",
  );
}

export function getPublicPremiumContents(query = { page: 1, pageSize: 3 }) {
  return required(
    publicGet(
      "/api/v1/public/premium-contents",
      publicPremiumContentListResponseSchema,
      {
        tags: [],
        query,
        fresh: true,
      },
    ),
    "premium content previews",
  );
}

export function getPublicNewsPage(
  query: ListQuery & { sortBy?: "publishedAt" | "createdAt" },
) {
  return required(
    publicGet("/api/v1/public/news", newsListResponseSchema, {
      tags: [PUBLIC_CACHE_TAGS.news],
      query: { sortOrder: "desc", sortBy: "publishedAt", ...query },
    }),
    "news list",
  );
}

export function getPublicNewsCategories() {
  return required(
    publicGet(
      "/api/v1/public/news-categories",
      newsCategoryListResponseSchema,
      {
        tags: [PUBLIC_CACHE_TAGS.news],
        query: { page: 1, pageSize: 100, sortBy: "name", sortOrder: "asc" },
      },
    ),
    "news categories",
  );
}

/** Slug or legacy numeric id. Memoised per request (metadata + page share it). */
export const getPublicNewsArticle = cache(async (slugOrId: string) => {
  const path = /^\d+$/.test(slugOrId)
    ? `/api/v1/public/news/${slugOrId}`
    : `/api/v1/public/news/slug/${encodeURIComponent(slugOrId)}`;
  const body = await publicGet(path, dataResponseSchema(newsDtoSchema), {
    tags: [PUBLIC_CACHE_TAGS.news],
  });
  return body?.data ?? null;
});

export function getPublicProductsPage(query: ListQuery & ProductTypeQuery) {
  return required(
    publicGet("/api/v1/public/products", productListResponseSchema, {
      tags: [PUBLIC_CACHE_TAGS.products],
      query,
    }),
    "product list",
  );
}

/** With a type, only categories that contain published products of that type. */
export function getPublicProductCategories(query: ProductTypeQuery = {}) {
  return required(
    publicGet(
      "/api/v1/public/product-categories",
      productCategoryListResponseSchema,
      {
        tags: [PUBLIC_CACHE_TAGS.products],
        query: { page: 1, pageSize: 100, ...query },
      },
    ),
    "product categories",
  );
}

export const getPublicProduct = cache(async (id: string) => {
  if (!/^\d+$/.test(id)) return null;
  const body = await publicGet(
    `/api/v1/public/products/${id}`,
    dataResponseSchema(productDtoSchema),
    { tags: [PUBLIC_CACHE_TAGS.products] },
  );
  return body?.data ?? null;
});

/**
 * Resolves a /share/* slug. Never throws: the share page must still forward
 * the visitor when the API is down (it then falls back to the list page).
 */
async function shareLink(
  path: string,
  tag: string,
): Promise<ShareLinkDto | null> {
  try {
    const body = await publicGet(path, shareLinkResponseSchema, {
      tags: [tag],
    });
    return body?.data ?? null;
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        message: "share link unavailable",
        path,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return null;
  }
}

export const getPremiumContentShareLink = cache(async (slug: string) =>
  isPremiumContentShareSlug(slug)
    ? shareLink(
        shareLinkApiPaths.premiumContent(slug),
        PUBLIC_CACHE_TAGS.premiumContents,
      )
    : null,
);

export const getSpacePostShareLink = cache(async (shareSlug: string) =>
  parseSpacePostShareSlug(shareSlug)
    ? shareLink(
        shareLinkApiPaths.spacePost(shareSlug),
        PUBLIC_CACHE_TAGS.spaces,
      )
    : null,
);
