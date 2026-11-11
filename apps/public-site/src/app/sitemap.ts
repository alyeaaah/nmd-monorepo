import type { MetadataRoute } from "next";
import { getPublicNewsPage, getPublicProductsPage } from "@/lib/publicApi";
import { absoluteUrl } from "@/lib/seo";

// The API fetches are tagged, so publishing news or products refreshes this too.
export const revalidate = 3600;

const STATIC_PATHS = [
  "/",
  "/about/dexa-nigeria",
  "/about/dexa-international",
  "/products",
  "/science-quality",
  "/our-impact",
  "/news",
  "/contact",
  "/hcp-access",
  "/safety/side-effect",
  "/safety/quality-issue",
  "/safety/medical-information",
  "/privacy-notice",
  "/cookie-notice",
  "/terms-of-use",
  "/accessibility",
];

const PAGE_SIZE = 100; // API maximum
const MAX_PAGES = 50;

/** Every page of a list endpoint, stopping at the last one. */
async function allPages<T>(
  load: (page: number) => Promise<{ data: T[]; meta: { total: number } }>,
) {
  const items: T[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const { data, meta } = await load(page);
    items.push(...data);
    if (data.length < PAGE_SIZE || items.length >= meta.total) break;
  }
  return items;
}

async function newsEntries(): Promise<MetadataRoute.Sitemap> {
  const news = await allPages((page) =>
    getPublicNewsPage({ page, pageSize: PAGE_SIZE }),
  );
  return news.map((article) => ({
    url: absoluteUrl(`/news/${article.slug ?? article.id}`),
    lastModified: article.updatedAt,
    changeFrequency: "monthly",
    priority: 0.7,
  }));
}

async function productEntries(): Promise<MetadataRoute.Sitemap> {
  const products = await allPages((page) =>
    getPublicProductsPage({ page, pageSize: PAGE_SIZE, type: "internal,external" }),
  );
  return products.map((product) => ({
    url: absoluteUrl(`/products/${product.id}`),
    lastModified: product.updatedAt,
    changeFrequency: "monthly",
    priority: 0.6,
  }));
}

/** An unreachable API still yields the static pages rather than failing the sitemap. */
async function orEmpty(load: () => Promise<MetadataRoute.Sitemap>, what: string) {
  try {
    return await load();
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        message: `sitemap ${what} unavailable`,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [news, products] = await Promise.all([
    orEmpty(newsEntries, "news"),
    orEmpty(productEntries, "products"),
  ]);
  return [
    ...STATIC_PATHS.map((path) => ({
      url: absoluteUrl(path),
      changeFrequency:
        path === "/" || path === "/news" ? ("daily" as const) : ("monthly" as const),
      priority: path === "/" ? 1 : 0.5,
    })),
    ...news,
    ...products,
  ];
}
