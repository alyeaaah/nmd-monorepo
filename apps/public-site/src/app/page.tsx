import { getReaderRubrics, loadRubricHighlights, loadVisualStories } from "@/lib/readerRubrics";
import { HomeHero } from "./home-hero";
import { getPublicHomepageLead, getPublicNewsPage, getPublicProductsPage } from "@/lib/publicApi";
import { loadHomepageNews, loadOptionalProducts } from "@/lib/homepage";
import type { ProductCardProps } from "@repo/ui";
import { getCatalogVisibility } from "@/lib/catalogVisibility";

import { productHref } from "@/utils/product";

async function getHomepageProducts(): Promise<ProductCardProps[]> {
  const products = await getPublicProductsPage({ page: 1, pageSize: 4 });
  return products.data.map((product) => ({
    name: product.name,
    category: product.category?.name ?? "Product",
    href: productHref(product),
    imageUrl: product.primaryImageUrl ?? undefined,
  }));
}

export const revalidate = 3600;

export default async function HomePage() {
  const showProducts = await getCatalogVisibility();
  const [products, news, rubrics, visual] = await Promise.all([
    loadOptionalProducts(showProducts, getHomepageProducts),
    loadHomepageNews({
      getLead: getPublicHomepageLead,
      getFeed: async () => (await getPublicNewsPage({ page: 1, pageSize: 4, sortBy: "publishedAt" })).data,
    }),
    getReaderRubrics(),
    loadVisualStories(),
  ]);
  const highlights = await loadRubricHighlights(rubrics ?? []);
  return <HomeHero highlights={highlights} rubricsAvailable={rubrics!==null} visual={visual} products={products ?? undefined} newsState={news.state} lead={news.lead} news={news.latest} showProducts={showProducts} productsUnavailable={showProducts && products === null} />;
}
