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
  toggle: (id: string) => Promise<void>;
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
    mutationFn: async ({ id, remove }: { id: string; remove: boolean }) => {
      const contentId = Number(id);
      if (remove) {
        await BookmarkApiClient.removeBookmark(undefined, {
          params: { contentType, contentId },
        });
      } else {
        await BookmarkApiClient.createBookmark({ contentType, contentId });
      }
    },
  });
  const saved = new Set(status.data ?? []);

  /** Saves the item, or removes it when it is already saved (TC-JRNL-04, TC-PREM-04). */
  async function toggle(id: string) {
    if (inFlight.current.has(id)) return;
    const remove = saved.has(id);
    inFlight.current.add(id);
    setPending(new Set(inFlight.current));
    try {
      await mutation.mutateAsync({ id, remove });
      cache.setQueriesData<string[]>(
        { queryKey: ["content-bookmarks", contentType] },
        (previous) =>
          previous
            ? remove
              ? previous.filter((savedId) => savedId !== id)
              : [...new Set([...previous, id])]
            : previous,
      );
      if (remove) void message.success("Removed from Saved for Later");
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
        toggle,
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
      className={`${iconOnly ? "h-9 w-9 p-0 !text-body-md" : "!text-caption"} rounded-full ${saved ? "!border-emerald-100 !bg-emerald-100 !text-emerald-800" : "border-brand-500 bg-surface text-brand-500"}`}
      aria-label={`${saved ? "Remove bookmark" : "Bookmark"} ${title}`}
      aria-pressed={saved}
      title={
        state.failed
          ? "Unable to load bookmark status. Click to retry."
          : saved
            ? "Saved. Click to remove from your bookmarks"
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
      disabled={state.loading}
      onClick={() =>
        state.failed ? state.retry() : void state.toggle(contentId)
      }
    >
      {iconOnly ? undefined : "Bookmark"}
    </Button>
  );
}
