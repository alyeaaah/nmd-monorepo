import type {
  HcpJournalListQuery,
  JournalAccessType,
} from "@repo/shared-schema/v1";

export type HcpJournalAccessFilter = "all" | JournalAccessType;
export type HcpJournalSortFilter = HcpJournalListQuery["sort"];

export function hcpJournalListQueryFromSearch(
  searchParams: URLSearchParams,
): HcpJournalListQuery {
  const page = Number(searchParams.get("page") ?? "1");
  const pageSize = Number(searchParams.get("pageSize") ?? "9");
  const q = searchParams.get("q")?.trim() || undefined;
  const categoryId = searchParams.get("categoryId") || undefined;
  const accessType = searchParams.get("accessType") || undefined;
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
    ...(categoryId ? { categoryId } : {}),
    ...(accessType === "OPEN_ACCESS" ||
    accessType === "HCP_ONLY" ||
    accessType === "SUBSCRIPTION" ||
    accessType === "METADATA_SUMMARY"
      ? { accessType }
      : {}),
    ...(Number.isFinite(year) && year > 0 ? { year } : {}),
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

export function accessTypeLabel(value: JournalAccessType) {
  return {
    OPEN_ACCESS: "Open Access",
    HCP_ONLY: "HCP Only",
    SUBSCRIPTION: "Subscription",
    METADATA_SUMMARY: "Metadata Summary",
  }[value];
}
