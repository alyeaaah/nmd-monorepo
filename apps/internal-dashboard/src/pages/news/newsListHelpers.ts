import { newsReviewStateSchema, newsListQuerySchema, type NewsListQuery } from "@repo/shared-schema/v1";

export type NewsStatusFilter = "all" | "DRAFT" | "PUBLISHED";

export function newsListQueryFromSearch(
  searchParams: URLSearchParams,
): NewsListQuery {
  const page = Number(searchParams.get("page") ?? "1");
  const pageSize = Number(searchParams.get("pageSize") ?? "20");
  const q = searchParams.get("q")?.trim() || undefined;
  const categoryId = searchParams.get("categoryId") || undefined;
  const reviewState = newsReviewStateSchema.safeParse(searchParams.get("reviewState"));
  const publicationStatus = searchParams.get("publicationStatus") || undefined;

  const date = newsListQuerySchema.shape.createdFrom.safeParse(searchParams.get("createdFrom") ?? undefined);
  const sortBy = newsListQuerySchema.shape.sortBy.safeParse(searchParams.get("sortBy") ?? undefined);
  return {
    ...(date.success && date.data ? { createdFrom: date.data } : {}),
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 20,
    sortBy: sortBy.success ? sortBy.data : "createdAt",
    sortOrder: "desc",
    ...(q ? { q } : {}),
    ...(reviewState.success ? { reviewState: reviewState.data } : {}),
    ...(categoryId ? { categoryId } : {}),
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
