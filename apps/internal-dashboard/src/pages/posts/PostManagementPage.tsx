import { Button } from "@repo/ui";
import dayjs from "dayjs";
import { SearchOutlined } from "@ant-design/icons";
import {
  Alert,
  DatePicker,
  Empty,
  Input,
  Select,
  Spin,
  Typography,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { postListQuerySchema } from "@repo/shared-schema";
import { usePosts, usePostSpaceOptions } from "../../hooks/posts";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { CreatePostModal } from "./CreatePostModal";
import { PostCard } from "./PostCard";

export function PostManagementPage() {
  const { can } = useAuthSession();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [spaceSearch, setSpaceSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const parsed = useMemo(
    () => postListQuerySchema.safeParse(Object.fromEntries(params)),
    [params],
  );
  const query = parsed.success ? parsed.data : postListQuerySchema.parse({});
  const posts = usePosts(query);
  const spaces = usePostSpaceOptions(spaceSearch);
  const rows = posts.data?.data ?? [];
  const patch = (changes: Record<string, string | undefined>) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    });
  useEffect(() => {
    setSearch(params.get("q") ?? "");
  }, [params.get("q")]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (search.trim() !== (params.get("q") ?? ""))
        patch({ q: search.trim() || undefined, page: undefined });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search, params]);
  const selectedSpace = spaces.data?.pages
    .flatMap((page) => page.data)
    .find((space) => space.id === query.spaceId);
  const spaceOptions =
    spaces.data?.pages
      .flatMap((page) => page.data)
      .map((space) => ({ value: space.id, label: space.name })) ?? [];
  if (query.spaceId && !selectedSpace)
    spaceOptions.unshift({ value: query.spaceId, label: "Selected space" });
  return (
    <div className="space-y-6">
      <div>
        <Typography.Title
          level={2}
          className="!mb-1 !font-display !text-heading-4 !text-navy-500"
        >
          Post Management
        </Typography.Title>
        <Typography.Text className="text-slate-500">
          Manage posts for each space
        </Typography.Text>
      </div>
      {!parsed.success && (
        <Alert
          type="warning"
          message="Some URL filters are invalid. Showing all posts."
          action={<Button onClick={() => setParams({})}>Reset filters</Button>}
        />
      )}
      <div className="flex flex-wrap items-center gap-4 rounded-xl bg-white p-5 sm:p-7">
        <Input
          prefix={<SearchOutlined className="text-slate-400" />}
          className="!w-full lg:!w-80"
          size="large"
          placeholder="Search post, space or slug"
          aria-label="Search posts"
          maxLength={160}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          allowClear
        />
        <Select
          className="w-full sm:w-48"
          size="large"
          placeholder="All Spaces"
          aria-label="Filter by space"
          allowClear
          showSearch
          filterOption={false}
          value={query.spaceId}
          onChange={(value) => patch({ spaceId: value, page: undefined })}
          onSearch={setSpaceSearch}
          options={spaceOptions}
          loading={spaces.isFetching}
          onPopupScroll={(event) => {
            const el = event.target as HTMLElement;
            if (
              el.scrollTop + el.clientHeight >= el.scrollHeight - 30 &&
              spaces.hasNextPage &&
              !spaces.isFetchingNextPage
            )
              void spaces.fetchNextPage();
          }}
        />
        <DatePicker.RangePicker
          size="large"
          className="w-full sm:w-auto"
          value={
            query.from && query.to ? [dayjs(query.from), dayjs(query.to)] : null
          }
          onChange={(value) => {
            patch({
              from: value?.[0]?.startOf("day").toISOString(),
              to: value?.[1]?.endOf("day").toISOString(),
              page: undefined,
            });
          }}
        />
        {can("post_management.create") && (
          <Button
            size="lg"

            variant="primary"
            className="sm:ml-auto"
            onClick={() => setCreating(true)}
          >
            Create Post
          </Button>
        )}
        {query.postId && (
          <Button onClick={() => patch({ postId: undefined, page: undefined })}>
            Show all posts
          </Button>
        )}
      </div>
      {spaces.isError && (
        <Alert
          type="error"
          message="Unable to load space filters"
          action={<Button onClick={() => void spaces.refetch()}>Retry</Button>}
        />
      )}
      {posts.isError && (
        <Alert
          type="error"
          showIcon
          message={toDashboardApiError(posts.error).message}
          action={<Button onClick={() => void posts.refetch()}>Retry</Button>}
        />
      )}
      {posts.isLoading ? (
        <div className="flex justify-center p-12">
          <Spin size="large" />
        </div>
      ) : (
        <div
          className={posts.isFetching ? "space-y-5 opacity-60" : "space-y-5"}
          aria-busy={posts.isFetching}
        >
          {rows.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}
      {!posts.isLoading && !posts.isError && rows.length === 0 && (
        <div className="rounded-xl bg-white p-12">
          <Empty description="No posts match the current filters." />
        </div>
      )}
      {(posts.data?.meta.total ?? 0) > 0 && (
        <nav
          aria-label="Posts pagination"
          className="flex flex-wrap items-center justify-end gap-3"
        >
          <Button
            variant="outline"
            disabled={query.page <= 1 || posts.isFetching}
            onClick={() => patch({ page: String(query.page - 1) })}
          >
            Previous
          </Button>
          <span className="text-sm text-slate-500" aria-live="polite">
            Page {query.page} of{" "}
            {Math.max(
              1,
              Math.ceil((posts.data?.meta.total ?? 0) / query.pageSize),
            )}
          </span>
          <Button
            variant="outline"
            disabled={
              query.page * query.pageSize >= (posts.data?.meta.total ?? 0) ||
              posts.isFetching
            }
            onClick={() => patch({ page: String(query.page + 1) })}
          >
            Next
          </Button>
        </nav>
      )}
      {creating && <CreatePostModal onClose={() => setCreating(false)} />}
    </div>
  );
}
