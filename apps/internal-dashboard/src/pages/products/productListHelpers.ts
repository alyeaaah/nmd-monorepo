import type { ProductListQuery, ProductType } from "@repo/shared-schema/v1";

export type ProductStatusFilter = "all" | "DRAFT" | "PUBLISHED";
export type ProductTypeFilter = ProductType | "all";

const ALL_PRODUCT_TYPES: ProductType[] = ["internal", "external"];

/**
 * The URL carries `type=external` or `type=all`; no param means internal-only,
 * matching the API default.
 */
export function productTypesFromFilter(filter: ProductTypeFilter): ProductType[] {
  return filter === "all" ? ALL_PRODUCT_TYPES : [filter];
}

export function productTypeFilterFromTypes(
  types: readonly ProductType[] | undefined,
): ProductTypeFilter {
  if (!types?.length) return "internal";
  if (ALL_PRODUCT_TYPES.every((type) => types.includes(type))) return "all";
  return types[0];
}

function productTypeFilterFromSearch(value: string | null | undefined) {
  return value === "external" || value === "all" ? value : "internal";
}

export function productListQueryFromSearch(
  searchParams: URLSearchParams,
): Partial<ProductListQuery> {
  const page = Number(searchParams.get("page") ?? "1");
  const pageSize = Number(searchParams.get("pageSize") ?? "20");
  const q = searchParams.get("q")?.trim();
  const categoryId = searchParams.get("categoryId")?.trim();
  const publicationStatus = searchParams.get("publicationStatus")?.trim();
  const typeFilter = productTypeFilterFromSearch(
    searchParams.get("type")?.trim(),
  );

  return {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 20,
    ...(q ? { q } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(publicationStatus === "DRAFT" || publicationStatus === "PUBLISHED"
      ? { publicationStatus }
      : {}),
    ...(typeFilter !== "internal"
      ? { type: productTypesFromFilter(typeFilter) }
      : {}),
  };
}

export function updateSearchParams(
  searchParams: URLSearchParams,
  changes: Record<string, string | undefined>,
): URLSearchParams {
  const next = new URLSearchParams(searchParams);
  Object.entries(changes).forEach(([key, value]) => {
    if (value === undefined || value === "") {
      next.delete(key);
    } else {
      next.set(key, value);
    }
  });
  return next;
}

export function statusColor(isActive: boolean) {
  return isActive ? "success" : "default";
}

export function publicationColor(publicationStatus: "DRAFT" | "PUBLISHED") {
  return publicationStatus === "PUBLISHED" ? "processing" : "warning";
}

export function formatProductType(type: ProductType) {
  return type === "external" ? "External" : "Internal";
}

export function productTypeColor(type: ProductType) {
  return type === "external" ? "geekblue" : "default";
}

export function formatDosageForm(dosageForm: "tablet" | "syrup" | null) {
  if (!dosageForm) return "-";
  return dosageForm === "tablet" ? "Tablet" : "Syrup";
}

export function formatCategoryName(
  category: { name: string } | null | undefined,
) {
  return category?.name ?? "-";
}
