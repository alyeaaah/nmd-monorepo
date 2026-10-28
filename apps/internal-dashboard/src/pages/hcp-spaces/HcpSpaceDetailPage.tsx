import {
  ArrowLeftOutlined,
  AppstoreOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { Alert, Empty, Select, Spin, Typography } from "antd";
import { Button } from "@repo/ui";
import { hcpSpacePostQuerySchema } from "@repo/shared-schema";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  useHcpSpaceDetail,
  useHcpSpaceList,
  useHcpSpacePosts,
} from "../../hooks/hcp-spaces";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { PostCard } from "../posts/PostCard";
import { SpaceAction } from "./HcpSpacesPage";
import { hcpSpaceReturnPath } from "./hcpSpaceHelpers";

export function HcpSpaceDetailPage() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { can } = useAuthSession();
  const detail = useHcpSpaceDetail(id);
  const space = detail.data?.data;
  const parsed = hcpSpacePostQuerySchema.safeParse(Object.fromEntries(params));
  const query = parsed.success
    ? parsed.data
    : hcpSpacePostQuerySchema.parse({});
  const posts = useHcpSpacePosts(id, query, Boolean(space?.canReadPosts));
  const joined = useHcpSpaceList({
    joinStatus: "active",
    page: 1,
    pageSize: 30,
  });
  const returnTo = hcpSpaceReturnPath(params.get("returnTo"));
  const patch = (updates: Record<string, string | undefined>) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      for (const [key, value] of Object.entries(updates)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    });
  if (detail.isLoading)
    return (
      <div className="grid min-h-64 place-items-center">
        <Spin size="large" />
      </div>
    );
  if (detail.isError || !space)
    return (
      <div className="space-y-4">
        <Button
          variant="outline"
          icon={<ArrowLeftOutlined />}
          onClick={() => navigate(returnTo)}
        >
          Discover Spaces
        </Button>
        <Alert
          type="error"
          showIcon
          message={
            detail.error
              ? toDashboardApiError(detail.error).message
              : "Space not found"
          }
          action={
            <Button variant="outline" onClick={() => void detail.refetch()}>
              Retry
            </Button>
          }
        />
      </div>
    );
  const pageCount = Math.max(
    1,
    Math.ceil((posts.data?.meta.total ?? 0) / query.pageSize),
  );
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        <Button
          variant="outline"
          size="sm"
          icon={<ArrowLeftOutlined />}
          aria-label="Back to spaces"
          className="mt-1"
          onClick={() => navigate(returnTo)}
        />
        <div className="min-w-0">
          <Typography.Title
            level={2}
            className="!mb-1 !font-semibold !text-heading-4 !text-navy-500"
          >
            {space.name}
          </Typography.Title>
          <p className="mb-2 whitespace-pre-wrap text-slate-500">
            {space.description}
          </p>
          <span className="inline-flex items-center gap-2 text-sm text-brand-500">
            <TeamOutlined />
            {space.activeMemberCount} Members
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-5">
        {space.canReadPosts && (
          <Select
            aria-label="Sort posts"
            className="w-36"
            value={query.sort}
            options={[
              { value: "latest", label: "Latest" },
              { value: "trending", label: "Trending" },
            ]}
            onChange={(sort) => patch({ sort, page: undefined })}
          />
        )}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <span className="text-sm text-slate-600">Spaces:</span>
          <span
            aria-current="page"
            className="inline-flex items-center gap-1 rounded-full bg-navy-500 px-4 py-2 text-sm !font-medium text-white"
          >
            <AppstoreOutlined />
            {space.name}
          </span>
          {joined.data?.data
            .filter((item) => item.id !== id)
            .slice(0, 5)
            .map((item) => (
              <Link
                key={item.id}
                to={`/hcp/spaces/${item.id}`}
                className="rounded-full border border-navy-500 px-4 py-2 text-sm font-medium text-navy-500 hover:bg-navy-50"
              >
                {item.name}
              </Link>
            ))}
        </div>
        <Button
          className="!rounded-full"
          onClick={() => navigate("/hcp/spaces")}
        >
          Discover Spaces
        </Button>
      </div>
      {!parsed.success && (
        <Alert
          type="warning"
          message="Some post filters are invalid. Showing the latest posts."
          action={
            <Button variant="outline" onClick={() => setParams({})}>
              Reset filters
            </Button>
          }
        />
      )}
      {!space.canInteract && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <Alert
            type="info"
            showIcon
            message={
              space.canReadPosts
                ? "Join this space to like posts and add comments."
                : space.joinStatus === "pending"
                  ? "Your join request is awaiting approval. Posts become available once approved."
                  : "Join this space to view its posts."
            }
          />
          {space.joinStatus === "rejected" ? (
            <Alert
              type="error"
              showIcon
              message={
                space.rejectionReason || "Your join request was rejected."
              }
            />
          ) : (
            <div className="max-w-sm">
              <SpaceAction space={space} onShowReason={() => { }} />
            </div>
          )}
        </section>
      )}
      {space.canReadPosts && (
        <>
          {query.postId && (
            <Button
              variant="outline"
              onClick={() => patch({ postId: undefined, page: undefined })}
            >
              Show all posts in this space
            </Button>
          )}
          {posts.isError && (
            <Alert
              type="error"
              showIcon
              message={toDashboardApiError(posts.error).message}
              action={
                <Button variant="outline" onClick={() => void posts.refetch()}>
                  Retry
                </Button>
              }
            />
          )}
          {posts.isLoading ? (
            <div className="grid min-h-64 place-items-center">
              <Spin size="large" />
            </div>
          ) : (
            <div className="space-y-5" aria-busy={posts.isFetching}>
              {posts.data?.data.map((post) => (
                <PostCard
                  key={`${id}:${post.id}`}
                  post={post}
                  spaceId={id}
                  spaceSlug={space.slug}
                  canInteract={space.canInteract && can("spaces.update")}
                />
              ))}
            </div>
          )}
          {!posts.isLoading &&
            !posts.isError &&
            posts.data?.data.length === 0 && (
              <div className="rounded-xl bg-white p-12">
                <Empty
                  description={
                    query.postId
                      ? "This post is no longer available in this space."
                      : "No posts in this space yet."
                  }
                />
              </div>
            )}
          {pageCount > 1 && (
            <nav
              aria-label="Space posts pagination"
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
                Page {query.page} of {pageCount}
              </span>
              <Button
                variant="outline"
                disabled={query.page >= pageCount || posts.isFetching}
                onClick={() => patch({ page: String(query.page + 1) })}
              >
                Next
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
