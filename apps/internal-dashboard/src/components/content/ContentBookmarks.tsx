import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookFilled, BookOutlined, ReloadOutlined } from "@ant-design/icons";
import { message } from "antd";
import { Button } from "@repo/ui/button";
import type { BookmarkContentType } from "@repo/shared-schema";
import { BookmarkApiClient, BookmarkApiHooks } from "../../hooks/bookmarks";
import { toDashboardApiError } from "../../hooks/roles/apiError";

interface BookmarkContextValue {
  saved: Set<string>;
  pending: Set<string>;
  loading: boolean;
  failed: boolean;
  save: (id: string) => Promise<void>;
  retry: () => void;
}
const BookmarkContext = createContext<BookmarkContextValue | null>(null);

export function ContentBookmarksProvider({
  contentType,
  contentIds,
  children,
}: {
  contentType: BookmarkContentType;
  contentIds: string[];
  children: ReactNode;
}) {
  const ids = [...new Set(contentIds)].sort().join(",");
  const cache = useQueryClient();
  const inFlight = useRef(new Set<string>());
  const [pending, setPending] = useState(new Set<string>());
  const status = useQuery({
    queryKey: ["content-bookmarks", contentType, ids],
    enabled: Boolean(ids),
    meta: { showGlobalLoading: false },
    queryFn: async () => {
      const result = await BookmarkApiClient.listBookmarks({
        queries: {
          contentType,
          contentIds: ids,
          page: 1,
          pageSize: 100,
          sort: "newest",
        },
      });
      return result.data.map((item) => item.contentId);
    },
  });
  const mutation = useMutation({
    meta: { showGlobalLoading: false },
    mutationFn: (id: string) =>
      BookmarkApiClient.createBookmark({ contentType, contentId: Number(id) }),
  });
  const saved = new Set(status.data ?? []);

  async function save(id: string) {
    if (saved.has(id) || inFlight.current.has(id)) return;
    inFlight.current.add(id);
    setPending(new Set(inFlight.current));
    try {
      await mutation.mutateAsync(id);
      cache.setQueriesData<string[]>(
        { queryKey: ["content-bookmarks", contentType] },
        (previous) => (previous ? [...new Set([...previous, id])] : previous),
      );
      await Promise.all([
        cache.invalidateQueries({
          queryKey: ["content-bookmarks", contentType],
        }),
        cache.invalidateQueries({
          queryKey: BookmarkApiHooks.getKeyByAlias("listBookmarks"),
        }),
      ]);
    } catch (error) {
      void message.error(toDashboardApiError(error).message);
    } finally {
      inFlight.current.delete(id);
      setPending(new Set(inFlight.current));
    }
  }

  return (
    <BookmarkContext.Provider
      value={{
        saved,
        pending,
        loading: Boolean(ids) && status.isLoading,
        failed: status.isError,
        save,
        retry: () => {
          void status.refetch();
        },
      }}
    >
      {children}
    </BookmarkContext.Provider>
  );
}

export function ContentBookmarkButton({
  contentId,
  title,
  iconOnly = false,
}: {
  contentId: string;
  title: string;
  iconOnly?: boolean;
}) {
  const state = useContext(BookmarkContext);
  if (!state)
    throw new Error("ContentBookmarkButton requires ContentBookmarksProvider");
  const saved = state.saved.has(contentId);
  return (
    <Button
      variant={saved ? "success" : "outline"}
      size="sm"
      className={`${iconOnly ? "h-9 w-9 p-0 !text-body-md" : "!text-caption"} rounded-full ${saved ? "!border-emerald-100 !bg-emerald-100 !text-emerald-800 disabled:opacity-100" : "border-brand-500 bg-surface text-brand-500"}`}
      aria-label={`${saved ? "Bookmarked" : "Bookmark"} ${title}`}
      aria-pressed={saved}
      title={
        state.failed
          ? "Unable to load bookmark status. Click to retry."
          : saved
            ? "Saved to your bookmarks"
            : "Save to bookmarks"
      }
      icon={
        state.failed ? (
          <ReloadOutlined />
        ) : saved ? (
          <BookFilled />
        ) : (
          <BookOutlined />
        )
      }
      loading={state.pending.has(contentId)}
      disabled={state.loading || saved}
      onClick={() =>
        state.failed ? state.retry() : void state.save(contentId)
      }
    >
      {iconOnly ? undefined : "Bookmark"}
    </Button>
  );
}
