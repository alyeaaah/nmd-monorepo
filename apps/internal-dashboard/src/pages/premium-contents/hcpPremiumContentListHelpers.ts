import type {
  HcpPremiumContentListQuery,
  PremiumContentType,
} from "@repo/shared-schema/v1";

export type HcpPremiumContentTypeFilter = "all" | PremiumContentType;
export type HcpPremiumContentSortFilter = HcpPremiumContentListQuery["sort"];

export function hcpPremiumContentListQueryFromSearch(
  searchParams: URLSearchParams,
): HcpPremiumContentListQuery {
  const page = Number(searchParams.get("page") ?? "1");
  const pageSize = Number(searchParams.get("pageSize") ?? "9");
  const q = searchParams.get("q")?.trim() || undefined;
  const therapeuticArea = searchParams.get("therapeuticArea") || undefined;
  const type = searchParams.get("type") || undefined;
  const year = Number(searchParams.get("year") ?? "");
  const sort = searchParams.get("sort") || "newest";

  return {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 9,
    sort:
      sort === "oldest" || sort === "title" || sort === "newest"
        ? sort
        : "newest",
    ...(q ? { q } : {}),
    ...(therapeuticArea ? { therapeuticArea } : {}),
    ...(type === "ARTICLE" || type === "VIDEO" ? { type } : {}),
    ...(Number.isFinite(year) && year > 0 ? { year } : {}),
  };
}

/** True when search or a filter narrows the list (sort and paging do not). */
export function hasHcpPremiumContentFilters(query: HcpPremiumContentListQuery) {
  return Boolean(
    query.q || query.type || query.therapeuticArea || query.year,
  );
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

export function premiumContentTypeLabel(value: PremiumContentType) {
  return {
    ARTICLE: "Product monograph",
    VIDEO: "Video module",
  }[value];
}
