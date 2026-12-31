import { listSearchParam } from "./listParams";

export function newsPageHref(params: { page?: number; q?: string; categoryId?: string }) {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.categoryId) query.set("categoryId", params.categoryId);
  if (params.page && params.page > 1) query.set("page", String(params.page));
  const suffix = query.toString();
  return suffix ? `/news?${suffix}` : "/news";
}

// A URL observer is not a user edit. Only a genuinely changed input resets page.
export function editedNewsQueryHref(value: string, currentQuery: string | undefined, categoryId?: string) {
  const q = listSearchParam(value);
  return q === listSearchParam(currentQuery) ? null : newsPageHref({ q, categoryId });
}
