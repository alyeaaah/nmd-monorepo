import { HomeHero } from "./home-hero";
import type { ProductListItemDto } from "@repo/shared-schema";
import { getPublicHomepageLead, getPublicNewsPage, getPublicProductsPage } from "@/lib/publicApi";
import { dosageFormCardProps } from "@/utils/product";
import { loadHomepageNews, loadOptionalProducts } from "@/lib/homepage";
import type { ProductCardProps } from "@repo/ui";

function productSlug(product: Pick<ProductListItemDto, "name">) {
  return product.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function productHref(product: Pick<ProductListItemDto, "id" | "name">) {
  return `/products/${product.id}?name=${productSlug(product)}`;
}

async function getHomepageProducts(): Promise<ProductCardProps[]> {
  const products = await getPublicProductsPage({ page: 1, pageSize: 4 });
  return products.data.map((product) => ({
    name: product.name,
    category: product.category?.name ?? "Product",
    ...dosageFormCardProps(product.dosageForm),
    href: productHref(product),
    imageUrl: product.primaryImageUrl ?? undefined,
  }));
}

export const revalidate = 3600;

// The PRD sets the first Show products value to off. Issue #62 will replace
// this default with the persisted setting; hidden catalogs must not be queried.
const SHOW_PRODUCTS = false;

export default async function HomePage() {
  const [products, news] = await Promise.all([
    loadOptionalProducts(SHOW_PRODUCTS, getHomepageProducts),
    loadHomepageNews({
      getLead: getPublicHomepageLead,
      getFeed: async () => (await getPublicNewsPage({ page: 1, pageSize: 4, sortBy: "publishedAt" })).data,
    }),
  ]);
  return <HomeHero products={products ?? undefined} newsState={news.state} lead={news.lead} news={news.latest} showProducts={SHOW_PRODUCTS} />;
}
