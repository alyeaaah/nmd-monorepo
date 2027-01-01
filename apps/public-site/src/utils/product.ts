import type { PublicProductListItemDto } from "@repo/shared-schema/v1";

export function productHref(product: Pick<PublicProductListItemDto, "id">) {
  return `/products/${product.id}`;
}

// General catalog eligibility, not the historical source type, determines
// public visibility. Keep listing, homepage, filters and sitemap consistent.
export const PUBLIC_CATALOG_TYPES = "internal,external";

export function normalizeCatalogProductId(value: string) {
  if (!/^\d{1,19}$/.test(value)) return null;
  const id = BigInt(value);
  return id > 0n && id <= 9223372036854775807n ? String(id) : null;
}

export function productPageNumber(value?: string | string[]) {
  const n = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : 1;
  return Number.isSafeInteger(n) && n > 0 && n <= Math.floor(2_147_483_647 / 6) + 1 ? n : 1;
}

export function productPageHref({ page, q, categoryId }: { page?: number; q?: string; categoryId?: string }) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (categoryId) params.set("categoryId", categoryId);
  if (page && page > 1) params.set("page", String(page));
  return "/products" + (params.size ? "?" + params.toString() : "") + "#portfolio";
}
