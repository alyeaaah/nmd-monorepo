import type { JournalListQuery } from "@repo/shared-schema/v1";

export type JournalStatusFilter = "all" | "DRAFT" | "PUBLISHED";

export function journalListQueryFromSearch(
  searchParams: URLSearchParams,
): JournalListQuery {
  return {
    page: Number(searchParams.get("page") || 1),
    pageSize: Number(searchParams.get("pageSize") || 10),
    ...(searchParams.get("q") ? { q: searchParams.get("q") ?? "" } : {}),
    ...(searchParams.get("categoryId")
      ? { categoryId: searchParams.get("categoryId") ?? "" }
      : {}),
    ...(searchParams.get("publicationStatus")
      ? {
          publicationStatus: searchParams.get("publicationStatus") as
            | "DRAFT"
            | "PUBLISHED",
        }
      : {}),
  };
}

export function updateSearchParams(
  current: URLSearchParams,
  updates: Record<string, string | undefined>,
) {
  const next = new URLSearchParams(current);
  for (const [key, value] of Object.entries(updates)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return next;
}

export function journalStatusColor(status: "DRAFT" | "PUBLISHED") {
  return status === "PUBLISHED" ? "success" : "default";
}

export function journalAccessTypeLabel(value: string) {
  const labels: Record<string, string> = {
    OPEN_ACCESS: "Open Access",
    HCP_ONLY: "HCP Only",
    SUBSCRIPTION: "Subscription",
    METADATA_SUMMARY: "Metadata and editorial summary",
  };
  return labels[value] ?? value;
}
