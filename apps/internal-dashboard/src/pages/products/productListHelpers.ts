import type { ProductListQuery } from "@repo/shared-schema/v1";

export type ProductStatusFilter = "all" | "DRAFT" | "PUBLISHED";

export function productListQueryFromSearch(
  searchParams: URLSearchParams,
): Partial<ProductListQuery> {
  const page = Number(searchParams.get("page") ?? "1");
  const pageSize = Number(searchParams.get("pageSize") ?? "20");
  const q = searchParams.get("q")?.trim();
  const categoryId = searchParams.get("categoryId")?.trim();
  const publicationStatus = searchParams.get("publicationStatus")?.trim();

  return {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 20,
    ...(q ? { q } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(publicationStatus === "DRAFT" || publicationStatus === "PUBLISHED"
      ? { publicationStatus }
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

export function formatDosageForm(dosageForm: "tablet" | "syrup" | null) {
  if (!dosageForm) return "-";
  return dosageForm === "tablet" ? "Tablet" : "Syrup";
}

export function formatCategoryName(
  category: { name: string } | null | undefined,
) {
  return category?.name ?? "-";
}
