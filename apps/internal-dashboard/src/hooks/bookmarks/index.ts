import { useMemo } from "react";
import { ZodiosHooks } from "@zodios/react";
import type { BookmarkListQuery } from "@repo/shared-schema/v1";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { BookmarkApiEndpoints } from "./endpoints";

export const BookmarkApiClient = createAuthenticatedZodiosClient(
  BookmarkApiEndpoints,
);
export const BookmarkApiHooks = new ZodiosHooks(
  "bookmarks",
  BookmarkApiClient,
);

export function normalizeBookmarkListQuery(
  query: Partial<BookmarkListQuery> = {},
): BookmarkListQuery {
  return {
    page: query.page ?? 1,
    pageSize: query.pageSize ?? 20,
    sort: query.sort ?? "newest",
    ...(query.contentIds ? { contentIds: query.contentIds } : {}),
    ...(query.contentType ? { contentType: query.contentType } : {}),
  };
}

export function useBookmarkList(query: Partial<BookmarkListQuery> = {}) {
  const normalizedQuery = useMemo(
    () => normalizeBookmarkListQuery(query),
    [query.contentType, query.contentIds, query.page, query.pageSize, query.sort],
  );

  return BookmarkApiHooks.useListBookmarks(
    { queries: normalizedQuery },
    { keepPreviousData: true },
  );
}

export function useCreateBookmark() {
  return BookmarkApiHooks.useCreateBookmark();
}
