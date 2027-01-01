import type { MetadataRoute } from "next";
import { normalizeNewsId } from "@repo/shared-schema";
import { getPublicNewsPage, getPublicNewsCategoriesPage, getPublicProductsPage, getPublicAuthorProfilesPage, getPublicTopicsPage } from "@/lib/publicApi";
import { absoluteUrl } from "@/lib/seo";
import { getCatalogVisibility } from "@/lib/catalogVisibility";
import { newsHref } from "@/lib/newsArchive";
import { topicPageHref } from "@/lib/topicPage";
import { authorPageHref } from "@/lib/authorPage";

// Next 14's prerendered metadata route can retain the old XML even after
// revalidateTag/revalidatePath. Generate XML from the tagged API responses
// on request. The explicit one-hour news fetch cache in publicApi remains active;
// publishing/withdrawal/correction and catalog changes invalidate those tags.
export const revalidate = 0;

const STATIC_PATHS = [
  "/", "/about", "/about/editorial", "/news", "/contact",
  "/privacy-notice", "/cookie-notice", "/terms-of-use", "/accessibility",
];

const PAGE_SIZE = 100;
const MAX_COLLECTION_ROWS = 10_000;
const MAX_TOPIC_ROWS = 5_000;
const TOPIC_SPLIT_WARNING_ROWS = 4_000;
const SPLIT_WARNING_ROWS = 8_000;
const MAX_URL_BYTES = 1024;
const ID = /^\d{1,20}$/;

type Collection = "news" | "sections" | "products" | "authors" | "topics";
type Page<T> = { data: T[]; meta: { page: number; pageSize: number; total: number } };
type SitemapEntry = MetadataRoute.Sitemap[number];

function report(level: "warn" | "error", event: string, collection: Collection, details: Record<string, unknown> = {}) {
  console[level === "warn" ? "warn" : "error"](JSON.stringify({ level, event, collection, ...details }));
}

class CollectionLimit extends Error {
  constructor(readonly total: number) { super("Sitemap collection capacity exceeded"); }
}

/**
 * Fetch a measured complete collection, never silently cap a successful
 * result at 5,000. Stable API sort and ID tie-breaks are server-owned. A
 * changed total or inconsistent pagination means the snapshot is incomplete;
 * fail only that collection and retry after the tagged cache refresh.
 *
 * At most 100 pages per collection. All five combined are <=45,000 URLs
 * plus a small static set. See docs/sitemap.md for split/monitoring plan.
 */
async function allPages<T>(collection: Collection, load: (page: number) => Promise<Page<T>>) {
  const first = await load(1);
  const total = first.meta.total;
  const limit=collection==="topics"?MAX_TOPIC_ROWS:MAX_COLLECTION_ROWS;
  if (total > limit) throw new CollectionLimit(total);
  const splitAt=collection==="topics"?TOPIC_SPLIT_WARNING_ROWS:SPLIT_WARNING_ROWS;
  if (total >= splitAt) report("warn", "sitemap.capacity_near", collection, { total, splitAt, limit });

  const validate = (result: Page<T>, page: number) => {
    const expectedCount = Math.min(PAGE_SIZE, Math.max(0, total - (page - 1) * PAGE_SIZE));
    if (result.meta.page !== page || result.meta.pageSize !== PAGE_SIZE || result.meta.total !== total || result.data.length !== expectedCount) {
      throw new Error("Sitemap collection changed or returned inconsistent pagination");
    }
  };
  validate(first, 1);
  const items = [...first.data];
  // Bounded batches keep refresh latency manageable without overwhelming API.
  const lastPage = Math.ceil(total / PAGE_SIZE);
  for (let start = 2; start <= lastPage; start += 4) {
    const pages = Array.from({ length: Math.min(4, lastPage - start + 1) }, (_, i) => start + i);
    const results = await Promise.all(pages.map(load));
    results.forEach((result, i) => {
      validate(result, pages[i]);
      items.push(...result.data);
    });
  }
  return items;
}

function entry(path: string, lastModified?: string): SitemapEntry | null {
  const url = absoluteUrl(path);
  // Restrict output size as well as URL count. All normal route slugs/IDs
  // fit far below this bound. Never serialize a path with an invalid URL.
  if (Buffer.byteLength(url, "utf8") > MAX_URL_BYTES) return null;
  return { url, ...(lastModified ? { lastModified } : {}), changeFrequency: "monthly" };
}

function uniqueEntries(collection: Collection, items: (SitemapEntry | null)[]) {
  const urls = new Map<string, SitemapEntry>();
  let skipped = 0;
  let duplicates = 0;
  for (const item of items) {
    if (!item) { skipped++; continue; }
    const existing = urls.get(item.url);
    if (existing) {
      duplicates++;
      if (Date.parse(String(existing.lastModified ?? "")) >= Date.parse(String(item.lastModified ?? ""))) continue;
    }
    urls.set(item.url, item);
  }
  if (skipped || duplicates) report("warn", "sitemap.filtered_rows", collection, { skipped, duplicates });
  return [...urls.values()];
}

async function newsEntries() {
  const rows = await allPages("news", page => getPublicNewsPage({ page, pageSize: PAGE_SIZE, sortBy: "publishedAt" }));
  return uniqueEntries("news", rows.map(article => {
    if (article.publicationStatus !== "PUBLISHED" || article.deletedAt !== null) return null;
    if (normalizeNewsId(article.id) !== article.id) return null;
    // The shared builder falls back to the story's actual ID for stale numeric
    // or malformed legacy slugs; never emit another story's numeric alias.
    return entry(newsHref(article), article.updatedAt);
  }));
}

async function sectionEntries() {
  const rows = await allPages("sections", page => getPublicNewsCategoriesPage({ page, pageSize: PAGE_SIZE }));
  return uniqueEntries("sections", rows.map(section =>
    section.status && section.deletedAt === null
      ? entry(`/section/${encodeURIComponent(section.slug)}`, section.updatedAt) : null,
  ));
}

async function authorEntries() {
  const rows = await allPages("authors", page => getPublicAuthorProfilesPage(page, PAGE_SIZE));
  return uniqueEntries("authors", rows.map(author => entry(authorPageHref(author.slug))));
}

async function topicEntries() {
  const rows=await allPages("topics",page=>getPublicTopicsPage(page,PAGE_SIZE));
  return uniqueEntries("topics",rows.map(topic=>entry(topicPageHref(topic.slug))));
}

async function productEntries() {
  const rows = await allPages("products", page => getPublicProductsPage({ page, pageSize: PAGE_SIZE }));
  return uniqueEntries("products", rows.map(product =>
    ID.test(product.id) ? entry(`/products/${product.id}`) : null,
  ));
}

/** Preserve static pages and every healthy collection on partial outage. */
async function orEmpty(collection: Collection, load: () => Promise<MetadataRoute.Sitemap>) {
  try {
    return await load();
  } catch (error) {
    if (error instanceof CollectionLimit) {
      report("error", "sitemap.capacity_exceeded", collection, { total: error.total, limit: collection==="topics"?MAX_TOPIC_ROWS:MAX_COLLECTION_ROWS });
    } else {
      // Do not log incoming records, tokens or upstream credentials.
      report("error", "sitemap.collection_unavailable", collection);
    }
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const showProducts = await getCatalogVisibility();
  const [news, sections, products, authors, topics] = await Promise.all([
    orEmpty("news", newsEntries),
    orEmpty("sections", sectionEntries),
    showProducts ? orEmpty("products", productEntries) : Promise.resolve([]),
    orEmpty("authors", authorEntries),
    orEmpty("topics",topicEntries),
  ]);
  return [
    ...[...STATIC_PATHS, ...(showProducts ? ["/products"] : [])].map(path => ({ url: absoluteUrl(path), changeFrequency: path === "/" || path === "/news" ? "daily" as const : "monthly" as const })),
    ...sections, ...news, ...products, ...authors, ...topics,
  ];
}
