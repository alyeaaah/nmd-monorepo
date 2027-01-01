import { HomeHero } from "./home-hero";
import type { PublicProductListItemDto } from "@repo/shared-schema";
import { getPublicHomepageLead, getPublicNewsPage, getPublicProductsPage } from "@/lib/publicApi";
import { loadHomepageNews, loadOptionalProducts } from "@/lib/homepage";
import type { ProductCardProps } from "@repo/ui";
import { getCatalogVisibility } from "@/lib/catalogVisibility";

function productSlug(product: Pick<PublicProductListItemDto, "name">) {
  return product.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function productHref(product: Pick<PublicProductListItemDto, "id" | "name">) {
  return `/products/${product.id}?name=${productSlug(product)}`;
}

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
  const [products, news] = await Promise.all([
    loadOptionalProducts(showProducts, getHomepageProducts),
    loadHomepageNews({
      getLead: getPublicHomepageLead,
      getFeed: async () => (await getPublicNewsPage({ page: 1, pageSize: 4, sortBy: "publishedAt" })).data,
    }),
  ]);
  return <HomeHero products={products ?? undefined} newsState={news.state} lead={news.lead} news={news.latest} showProducts={showProducts} />;
}
