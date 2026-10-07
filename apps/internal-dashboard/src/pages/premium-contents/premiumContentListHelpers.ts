import type { PremiumContentListQuery } from "@repo/shared-schema/v1";

export type PremiumContentStatusFilter = "all" | "DRAFT" | "PUBLISHED";
export type PremiumContentTypeFilter = "all" | "ARTICLE" | "VIDEO";

export function premiumContentListQueryFromSearch(
  searchParams: URLSearchParams,
): PremiumContentListQuery {
  const page = Number(searchParams.get("page") ?? "1");
  const pageSize = Number(searchParams.get("pageSize") ?? "20");
  const q = searchParams.get("q")?.trim() || undefined;
  const type = searchParams.get("type") || undefined;
  const publicationStatus = searchParams.get("publicationStatus") || undefined;

  return {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 20,
    sortBy: "createdAt",
    sortOrder: "desc",
    ...(q ? { q } : {}),
    ...(type === "ARTICLE" || type === "VIDEO" ? { type } : {}),
    ...(publicationStatus === "DRAFT" || publicationStatus === "PUBLISHED"
      ? { publicationStatus }
      : {}),
  };
}

export function updateSearchParams(
  current: URLSearchParams,
  updates: Record<string, string | undefined>,
) {
  const next = new URLSearchParams(current);
  for (const [key, value] of Object.entries(updates)) {
    if (value === undefined || value === "") next.delete(key);
    else next.set(key, value);
  }
  return next;
}

export function publicationColor(status: "DRAFT" | "PUBLISHED") {
  return status === "PUBLISHED" ? "success" : "default";
}

export function contentTypeLabel(type: "ARTICLE" | "VIDEO") {
  return type === "ARTICLE" ? "Article" : "Video";
}
