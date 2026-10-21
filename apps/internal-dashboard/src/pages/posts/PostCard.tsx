import { Button } from "@repo/ui";
import {
  AppstoreOutlined,
  CommentOutlined,
  DeleteOutlined,
  LikeFilled,
  LikeOutlined,
  LinkOutlined,
  SendOutlined,
  ShareAltOutlined,
  WhatsAppOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Avatar,
  Input,
  Modal,
  Popover,
  Spin,
  Typography,
  message,
} from "antd";
import { useState } from "react";
import { Link, useHref } from "react-router-dom";
import type { PostDto } from "@repo/shared-schema";
import { usePostActions, usePostComments } from "../../hooks/posts";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { PostAttachments } from "./PostAttachments";

function dateLabel(date: string) {
  return new Date(date).toLocaleString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
export function PostCard({
  post,
  spaceId,
  canInteract = true,
}: {
  post: PostDto;
  spaceId?: string;
  canInteract?: boolean;
}) {
  const { user, can } = useAuthSession();
  const postHref = useHref(
    spaceId
      ? `/hcp/spaces/${spaceId}?postId=${encodeURIComponent(post.id)}`
      : `/posts?postId=${encodeURIComponent(post.id)}`,
  );
  const canUpdate =
    canInteract && can(spaceId ? "spaces.update" : "post_management.update");
  const canDelete = !spaceId && can("post_management.delete");
  const [showComments, setShowComments] = useState(Boolean(spaceId));
  const [comment, setComment] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<
    { type: "delete" } | { type: "delete-comment"; commentId: string } | null
  >(null);
  const [error, setError] = useState<string>();
  const comments = usePostComments(post.id, showComments, spaceId);
  const actions = usePostActions(spaceId);
  async function act(action: Parameters<typeof actions.mutateAsync>[0]) {
    setError(undefined);
    try {
      await actions.mutateAsync(action);
      return true;
    } catch (err) {
      setError(toDashboardApiError(err).message);
      return false;
    }
  }
  async function addComment() {
    if (!comment.trim()) return;
    const success = await act({
      type: "comment",
      id: post.id,
      body: comment.trim(),
    });
    if (success) {
      setComment("");
      setShowComments(true);
    }
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(
        new URL(postHref, window.location.origin).href,
      );
      message.success("Post link copied");
    } catch {
      message.error("Unable to copy the post link. Please try again.");
    }
  }
  return (
    <article
      id={`post-${post.id}`}
      className="break-words rounded-xl bg-white p-5 shadow-sm sm:p-8"
    >
      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          className="mb-4"
          action={
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setError(undefined)}
            >
              Dismiss
            </Button>
          }
        />
      )}
      <div className="mb-4 flex items-start gap-3">
        <Avatar
          size={44}
          src={post.author?.avatarUrl}
          className="shrink-0 !bg-brand-500"
        >
          {post.author?.name.slice(0, 1) ?? "A"}
        </Avatar>
        <div className="flex-1">
          <div className="font-display font-semibold">
            {post.author?.name ?? "Deleted user"}
          </div>
          <time dateTime={post.createdAt} className="text-sm text-slate-500">
            {dateLabel(post.createdAt)}
          </time>
        </div>
        {canDelete && (
          <Button
            variant="danger"
            icon={<DeleteOutlined />}
            aria-label="Delete post"
            disabled={actions.isLoading}
            className="!border-0 !bg-red-50"
            onClick={() => setDeleteTarget({ type: "delete" })}
          />
        )}
      </div>
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-navy-400">
        {post.spaces.map((space) => (
          <Link
            key={space.id}
            to={
              spaceId ? `/hcp/spaces/${space.id}` : `/posts?spaceId=${space.id}`
            }
            className="inline-flex items-center gap-1 text-inherit"
          >
            <AppstoreOutlined />
            {space.name}
          </Link>
        ))}
      </div>
      <h2 className="mb-1 font-display text-base font-bold">{post.title}</h2>
      <Typography.Paragraph
        className="!mb-4 whitespace-pre-wrap !text-base"
        ellipsis={{
          rows: 3,
          expandable: true,
          symbol: (
            <span className="font-semibold text-brand-500">See More</span>
          ),
        }}
      >
        {post.caption}
      </Typography.Paragraph>
      <PostAttachments attachments={post.attachments} />
      <div className="my-4 flex gap-3">
        <Button
          icon={post.likedByMe ? <LikeFilled /> : <LikeOutlined />}
          variant="ghost"
          className="!rounded-full !border-0 !bg-green-100 !text-green-700"
          disabled={!canUpdate || actions.isLoading}
          aria-label={`${post.likedByMe ? "Unlike" : "Like"} post`}
          aria-pressed={post.likedByMe}
          onClick={() =>
            void act({ type: post.likedByMe ? "unlike" : "like", id: post.id })
          }
        >
          {post.likeCount}
        </Button>
        <Button
          icon={<CommentOutlined />}
          variant="ghost"
          className="!rounded-full !border-0 !bg-red-50 !text-brand-500"
          aria-label="Toggle comments"
          aria-expanded={showComments}
          onClick={() => setShowComments((value) => !value)}
        >
          {post.commentCount}
        </Button>
        <Popover
          trigger="click"
          content={
            <div className="grid gap-1">
              {spaceId && (
                <Button
                  variant="ghost"
                  icon={<WhatsAppOutlined className="text-green-500" />}
                  onClick={() =>
                    window.open(
                      `https://wa.me/?text=${encodeURIComponent(`${post.title} ${new URL(postHref, window.location.origin).href}`)}`,
                      "_blank",
                      "noopener,noreferrer",
                    )
                  }
                >
                  WhatsApp
                </Button>
              )}
              <Button
                variant="ghost"
                icon={<LinkOutlined />}
                onClick={() => void copyLink()}
              >
                Copy Link
              </Button>
            </div>
          }
        >
          <Button
            icon={<ShareAltOutlined />}
            aria-label="Share post"
            variant="ghost"
            className="!rounded-full !border-0 !bg-blue-50 !text-navy-500"
          />
        </Popover>
      </div>
      {canUpdate && (
        <div className="mt-6 flex items-center gap-3">
          <Avatar
            size={40}
            src={user?.avatarUrl}
            className="shrink-0 !bg-brand-500"
          >
            {user?.name?.slice(0, 1) ?? "A"}
          </Avatar>
          <Input.TextArea
            autoSize={{ minRows: 1, maxRows: 4 }}
            aria-label="Type a comment"
            placeholder="Type a Comment..."
            maxLength={3000}
            value={comment}
            disabled={actions.isLoading}
            onChange={(event) => setComment(event.target.value)}
          />
          <Button
            variant="ghost"
            aria-label="Send comment"
            icon={<SendOutlined />}
            loading={actions.isLoading}
            disabled={!comment.trim()}
            onClick={() => void addComment()}
          />
        </div>
      )}
      {showComments && (
        <div className="mt-6 space-y-4 sm:ml-12">
          {comments.isLoading && <Spin />}
          {comments.isError && (
            <Alert
              type="error"
              message="Unable to load comments"
              action={
                <Button onClick={() => void comments.refetch()}>Retry</Button>
              }
            />
          )}
          {comments.data?.pages
            .flatMap((page) => page.data)
            .map((item) => (
              <div key={item.id} className="flex items-start gap-3">
                <Avatar
                  src={item.author?.avatarUrl}
                  className="shrink-0 !bg-orange-500"
                >
                  {item.author?.name.slice(0, 1) ?? "?"}
                </Avatar>
                <div className="min-w-0 flex-1 rounded-lg border border-slate-200 p-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <strong>{item.author?.name ?? "Deleted user"}</strong>
                    <time
                      className="text-xs text-slate-500"
                      dateTime={item.createdAt}
                    >
                      {dateLabel(item.createdAt)}
                    </time>
                  </div>
                  <p className="mb-0 mt-1 whitespace-pre-wrap break-words">
                    {item.body}
                  </p>
                </div>
                {canDelete && (
                  <Button
                    variant="danger"
                    icon={<DeleteOutlined />}
                    aria-label="Delete comment"
                    disabled={actions.isLoading}
                    onClick={() =>
                      setDeleteTarget({
                        type: "delete-comment",
                        commentId: item.id,
                      })
                    }
                  />
                )}
              </div>
            ))}
          {comments.data && comments.data.pages[0]?.meta.total === 0 && (
            <p className="text-sm text-slate-500">No comments yet.</p>
          )}
          {comments.hasNextPage && (
            <Button
              loading={comments.isFetchingNextPage}
              onClick={() => void comments.fetchNextPage()}
            >
              Load more comments
            </Button>
          )}
        </div>
      )}
      <Modal
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.type === "delete"
            ? "Delete this post?"
            : "Delete this comment?"
        }
        closable={false}
        maskClosable={!actions.isLoading}
        onCancel={() => {
          if (!actions.isLoading) setDeleteTarget(null);
        }}
        footer={
          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              disabled={actions.isLoading}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={actions.isLoading}
              onClick={async () => {
                if (
                  deleteTarget &&
                  (await act({ ...deleteTarget, id: post.id }))
                )
                  setDeleteTarget(null);
              }}
            >
              Delete
            </Button>
          </div>
        }
      >
        {error && (
          <Alert className="mb-4" type="error" showIcon message={error} />
        )}
        <p>
          {deleteTarget?.type === "delete"
            ? "This removes the post from all its spaces."
            : "This removes the comment from the post."}
        </p>
      </Modal>
    </article>
  );
}
