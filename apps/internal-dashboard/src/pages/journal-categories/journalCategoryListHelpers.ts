import type { JournalCategoryListQuery } from "@repo/shared-schema";

export type JournalCategoryStatusFilter = "all" | "true" | "false";

export function journalCategoryListQueryFromSearch(
  searchParams: URLSearchParams,
): Partial<JournalCategoryListQuery> {
  const page = Number(searchParams.get("page") ?? "1");
  const pageSize = Number(searchParams.get("pageSize") ?? "20");
  const q = searchParams.get("q")?.trim();
  const status = searchParams.get("status")?.trim();

  return {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 20,
    ...(q ? { q } : {}),
    ...(status === "true" || status === "false"
      ? { status: status === "true" }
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
