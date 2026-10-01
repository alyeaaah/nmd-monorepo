import { HomeHero } from "./home-hero";
import { clientEnv } from "@/config/env";
import {
  productListResponseSchema,
  type ProductListItemDto,
} from "@repo/shared-schema";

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
  const url = new URL("/api/v1/public/products", clientEnv.API_URL);
  url.searchParams.set("page", "1");
  url.searchParams.set("pageSize", "4");

  try {
    const response = await fetch(url, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return null;

    const parsed = productListResponseSchema.safeParse(await response.json());
    if (!parsed.success) return null;

    return parsed.data.data.map((product) => ({
      name: product.name,
      category: product.category?.name ?? "Product",
      form: product.dosageForm ?? "Product",
      href: productHref(product),
      imageUrl: product.primaryImageUrl ?? undefined,
    }));
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const products = await getHomepageProducts();
  return <HomeHero products={products ?? undefined} />;
}
