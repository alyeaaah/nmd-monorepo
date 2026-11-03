import { HomeHero } from "./home-hero";
import type { ProductListItemDto } from "@repo/shared-schema";
import { getPublicNewsPage, getPublicProductsPage } from "@/lib/publicApi";
import { dosageFormCardProps } from "@/utils/product";
import type { NewsCardProps } from "@repo/ui";

function productSlug(product: Pick<ProductListItemDto, "name">) {
  return product.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function productHref(product: Pick<ProductListItemDto, "id" | "name">) {
  return `/products/${product.id}?name=${productSlug(product)}`;
}

async function getHomepageProducts() {
  try {
    const products = await getPublicProductsPage({ page: 1, pageSize: 4 });
    return products.data.map((product) => ({
      name: product.name,
      category: product.category?.name ?? "Product",
      ...dosageFormCardProps(product.dosageForm),
      href: productHref(product),
      imageUrl: product.primaryImageUrl ?? undefined,
    }));
  } catch {
    return null;
  }
}

async function getHomepageNews(): Promise<NewsCardProps[] | null> {
  try {
    const news = await getPublicNewsPage({ page: 1, pageSize: 3 });
    return news.data.map((item) => ({
      tag: item.category?.name ?? "News",
      date: new Intl.DateTimeFormat("en", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(new Date(item.publishedAt ?? item.createdAt)),
      title: item.title,
      excerpt: item.metaDescription ?? "",
      href: `/news/${item.slug ?? item.id}`,
      imageUrl: item.thumbnailUrl ?? undefined,
    }));
  } catch {
    return null;
  }
}

export const revalidate = 3600;

export default async function HomePage() {
  const [products, news] = await Promise.all([
    getHomepageProducts(),
    getHomepageNews(),
  ]);
  return <HomeHero products={products ?? undefined} news={news ?? undefined} />;
}
