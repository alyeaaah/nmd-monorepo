import "server-only";
import { cache } from "react";
import { z } from "zod";
import {
  dataResponseSchema,
  newsAuthorSlugSchema, publicNewsAuthorSchema, publicNewsAuthorArchiveSchema, publicNewsAuthorListResponseSchema,
  newsTopicSlugSchema, publicNewsTopicArchiveSchema, publicNewsTopicListResponseSchema, publicTopicEligibilityResponseSchema,
  newsCategoryDtoSchema,
  newsCategorySlugParamSchema,
  newsCategoryListResponseSchema,
  newsDtoSchema,
  normalizeNewsId,
  newsSlugLookupSchema,
  newsListResponseSchema,
  publicProductCategoryListResponseSchema,
  publicProductDtoSchema,
  publicProductListResponseSchema,
} from "@repo/shared-schema";
import { clientEnv } from "@/config/env";
import { publicApiRequest } from "./serverApiRequest";
import { normalizeCatalogProductId, PUBLIC_CATALOG_TYPES } from "@/utils/product";

/**
 * Server-only access to the public API. News lists retain tagged caching;
 * article detail reads current visibility on each request.
 * Catalog records are fetched fresh when visibility is on: losing a tag
 * invalidation must never resurrect a formerly eligible product or category.
 * The backend still revalidates tags after admin writes for compatibility.
 */
export const PUBLIC_CACHE_TAGS = {
  news: "news",
  products: "products",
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
  options: { tags: string[]; query?: Query; fresh?: boolean; timeoutMs?: number },
): Promise<z.infer<S> | null> {
  const url = new URL(path, SERVER_API_URL);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== "")
      url.searchParams.set(key, String(value));
  }

  const response = await fetch(url, {
    ...publicApiRequest(url),
    ...(options.timeoutMs ? { signal: AbortSignal.timeout(options.timeoutMs) } : {}),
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

/** Author identity is a current editorial visibility decision, not cached
 * article metadata. Fail closed on stale/deactivated profiles. */
export const getPublicAuthorProfile = cache(async (slug: string) => {
  if (!newsAuthorSlugSchema.safeParse(slug).success) return null;
  const body = await publicGet(`/api/v1/public/news/authors/${encodeURIComponent(slug)}/profile`,
    dataResponseSchema(publicNewsAuthorSchema), { tags:[PUBLIC_CACHE_TAGS.news],fresh:true,timeoutMs:5000 });
  return body?.data ?? null;
});

export const getPublicAuthorArchive = cache(async (slug: string, page: number, pageSize: number) => {
  if (!newsAuthorSlugSchema.safeParse(slug).success) return null;
  return publicGet(`/api/v1/public/news/authors/${encodeURIComponent(slug)}`,
    publicNewsAuthorArchiveSchema, { tags:[PUBLIC_CACHE_TAGS.news], query:{page,pageSize},fresh:true, timeoutMs:5000 });
});

export function getPublicAuthorProfilesPage(page: number, pageSize: number) {
  return required(publicGet("/api/v1/public/news/authors", publicNewsAuthorListResponseSchema,
    { tags:[PUBLIC_CACHE_TAGS.news], query:{page,pageSize},fresh:true,timeoutMs:5000 }),"public authors");
}

export const getPublicTopicArchive=cache(async(slug:string,page:number,pageSize:number)=>{
  if(!newsTopicSlugSchema.safeParse(slug).success)return null;
  return publicGet(`/api/v1/public/news/topics/${encodeURIComponent(slug)}`,publicNewsTopicArchiveSchema,
    {tags:[PUBLIC_CACHE_TAGS.news],query:{page,pageSize},fresh:true,timeoutMs:5000});
});
export function getPublicTopicsPage(page:number,pageSize:number){
  return required(publicGet("/api/v1/public/news/topics",publicNewsTopicListResponseSchema,
    {tags:[PUBLIC_CACHE_TAGS.news],query:{page,pageSize},fresh:true,timeoutMs:5000}),"public topics");
}
/** Link eligibility is current editorial visibility, not cached tag text. */
export const getActiveTopicSlugs=cache(async(slugs:string)=>{
  if(!slugs)return [];
  const result=await publicGet("/api/v1/public/news/topics/eligibility/check",publicTopicEligibilityResponseSchema,
    {tags:[PUBLIC_CACHE_TAGS.news],query:{slugs},fresh:true,timeoutMs:5000});
  return result?.data??[];
});

export function getPublicNewsPage(
  query: ListQuery & { sortBy?: "publishedAt" | "createdAt"; mediaFormat?: "gallery" },
) {
  return required(
    publicGet("/api/v1/public/news", newsListResponseSchema, {
      tags: [PUBLIC_CACHE_TAGS.news],
      query: { sortOrder: "desc", sortBy: "publishedAt", ...query },
      // Search is a current live-revision projection; do not serve stale withdrawn matches.
      ...(query.q?{fresh:true}:{}),
    }),
    "news list",
  );
}

/** Curated homepage item. The API resolves the approved live revision or null. */
export async function getPublicHomepageLead() {
  const body = await publicGet(
    "/api/v1/public/news/lead",
    dataResponseSchema(newsDtoSchema.nullable()),
    { tags: [PUBLIC_CACHE_TAGS.news] },
  );
  return body?.data ?? null;
}

export function getPublicNewsCategoriesPage({ page, pageSize }: Pick<ListQuery, "page" | "pageSize">) {
  return required(
    publicGet(
      "/api/v1/public/news-categories",
      newsCategoryListResponseSchema,
      {
        tags: [PUBLIC_CACHE_TAGS.news],
        query: { page, pageSize, sortBy: "name", sortOrder: "asc" },
      },
    ),
    "news categories",
  );
}

export function getPublicNewsCategories() {
  return getPublicNewsCategoriesPage({ page: 1, pageSize: 100 });
}

/** Resolve a permanent section URL. Check current visibility before rendering. */
export const getPublicNewsCategoryBySlug = cache(async (slug: string) => {
  if (!newsCategorySlugParamSchema.safeParse(slug).success) return null;
  const body = await publicGet(
    `/api/v1/public/news-categories/${encodeURIComponent(slug)}`,
    dataResponseSchema(newsCategoryDtoSchema),
    { tags: [PUBLIC_CACHE_TAGS.news], fresh: true },
  );
  const category = body?.data;
  return category?.status && category.deletedAt === null ? category : null;
});

/** Slug or legacy numeric id. Memoised only per request (metadata + page share
 * it); never render a withdrawn article from a shared stale Next cache if
 * the post-withdrawal invalidation endpoint is unavailable. */
export const getPublicNewsArticle = cache(async (slugOrId: string) => {
  const numeric = /^\d+$/.test(slugOrId);
  const id = numeric ? normalizeNewsId(slugOrId) : null;
  // An invalid/missing numeric ID is not a slug fallback. Avoid a 400/500
  // from Prisma or the upstream API when a malformed URL is requested.
  if (numeric ? id === null : !newsSlugLookupSchema.safeParse(slugOrId).success) return null;
  const path = numeric
    ? `/api/v1/public/news/${id}`
    : `/api/v1/public/news/slug/${encodeURIComponent(slugOrId)}`;
  const body = await publicGet(path, dataResponseSchema(newsDtoSchema), {
    tags: [PUBLIC_CACHE_TAGS.news], fresh: true, timeoutMs: 5000,
  });
  return body?.data ?? null;
});

// Public general product DTO is intentionally an allowlist. Older cached
// clinical-shaped payloads cannot be upgraded into public general products.
const publicProductResponseSchema = dataResponseSchema(publicProductDtoSchema);

export function getPublicProductsPage(query: ListQuery & ProductTypeQuery) {
  return required(
    publicGet("/api/v1/public/products", publicProductListResponseSchema, {
      tags: [PUBLIC_CACHE_TAGS.products],
      query: { ...query, type: query.type ?? PUBLIC_CATALOG_TYPES },
      fresh: true, timeoutMs: 5000,
    }),
    "product list",
  );
}

/** Fetch the full bounded category set so a valid selected category is not
 * lost just because it lies beyond the first page of filter options. */
export async function getPublicProductCategories(query: ProductTypeQuery = {}) {
  const pageSize = 100;
  const load = (page: number) => required(publicGet(
    "/api/v1/public/product-categories", publicProductCategoryListResponseSchema,
    { tags: [PUBLIC_CACHE_TAGS.products], query: { page, pageSize, type: query.type ?? PUBLIC_CATALOG_TYPES },
      fresh: true, timeoutMs: 5000 },
  ), "product categories");
  const first = await load(1);
  const total = first.meta.total;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  // Same cap as the public sitemap, never silently serve a truncated set.
  if (pages > 100) throw new Error("Product category capacity exceeded");
  const validate = (result: typeof first, page: number) => {
    if (result.meta.page !== page || result.meta.pageSize !== pageSize || result.meta.total !== total ||
        result.data.length !== Math.min(pageSize, Math.max(0, total - (page - 1) * pageSize))) {
      throw new Error("Product category options changed during retrieval");
    }
  };
  validate(first, 1);
  const data = [...first.data];
  for (let start = 2; start <= pages; start += 4) {
    const batch = await Promise.all(Array.from({ length: Math.min(4, pages - start + 1) }, (_, i) => load(start + i)));
    for (const [index, result] of batch.entries()) { validate(result, start + index); data.push(...result.data); }
  }
  if (new Set(data.map(category => category.id)).size !== data.length) throw new Error("Duplicate product category options");
  return { ...first, data };
}

export const getPublicProduct = cache(async (id: string) => {
  const normalized = normalizeCatalogProductId(id);
  if (!normalized) return null;
  const body = await publicGet(
    `/api/v1/public/products/${normalized}`,
    publicProductResponseSchema,
    { tags: [PUBLIC_CACHE_TAGS.products], fresh: true, timeoutMs: 5000 },
  );
  return body?.data ?? null;
});
