import { Button } from "@repo/ui/button";
import {
  DownOutlined,
  PlusOutlined,
  RollbackOutlined,
  UpOutlined,
} from "@ant-design/icons";
import { Input, message } from "antd";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  SAFETY_REPORT_LOG_COMMENT_MAX_LENGTH,
  type SafetyReportLogDto,
} from "@repo/shared-schema";
import {
  createSafetyReportLogComment,
  safetyReportKeys,
} from "../../hooks/safety";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { formatRelativeTime } from "./safetyReportHelpers";

/**
 * Comment thread under one status change. Only rendered for users who can
 * update the report; the API returns no comments to anyone else.
 */
export function SafetyStatusLogComments({
  reportId,
  log,
  currentUserId,
}: {
  reportId: string;
  log: SafetyReportLogDto;
  currentUserId: string | undefined;
}) {
  const queryClient = useQueryClient();
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [showReplies, setShowReplies] = useState(true);
  const comments = log.comments;

  const post = async () => {
    const body = draft.trim();
    if (!body) return;
    setSaving(true);
    try {
      const response = await createSafetyReportLogComment(reportId, log.id, body);
      queryClient.setQueryData(safetyReportKeys.detail(reportId), response);
      setDraft("");
      setComposing(false);
      setShowReplies(true);
    } catch (error) {
      message.error(toDashboardApiError(error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid justify-items-start gap-2">
      {composing ? (
        <div className="grid w-full gap-2">
          <Input.TextArea
            autoFocus
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={SAFETY_REPORT_LOG_COMMENT_MAX_LENGTH}
            autoSize={{ minRows: 2, maxRows: 6 }}
            placeholder="Write a comment"
            disabled={saving}
            aria-label="Comment"
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              shape="round"
              className="!px-3"
              disabled={saving}
              onClick={() => {
                setComposing(false);
                setDraft("");
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              shape="round"
              className="!px-3"
              loading={saving}
              disabled={!draft.trim()}
              onClick={() => void post()}
            >
              Post comment
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant="outline"
          size="sm"
          shape="round"
          className="!px-3 font-sans text-navy-500"
          icon={<PlusOutlined />}
          onClick={() => setComposing(true)}
        >
          Add comment
        </Button>
      )}

      {comments.length > 0 ? (
        <>
          <Button
            variant="outline"
            size="sm"
            shape="round"
            className="!px-3 font-sans text-navy-500"
            icon={<RollbackOutlined />}
            aria-expanded={showReplies}
            onClick={() => setShowReplies((value) => !value)}
          >
            {showReplies ? "Hide replies" : `Show replies (${comments.length})`}
            {showReplies ? <UpOutlined /> : <DownOutlined />}
          </Button>
          {showReplies ? (
            <ul className="m-0 grid w-full list-none gap-2 border-l-2 border-slate-200 py-0 pl-3">
              {comments.map((comment) => (
                <li
                  key={comment.id}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2.5"
                >
                  <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-caption font-semibold text-navy-500">
                      {comment.authorId && comment.authorId === currentUserId
                        ? "You"
                        : (comment.authorName ?? "Unknown user")}
                    </span>
                    <time
                      dateTime={comment.createdAt}
                      title={new Date(comment.createdAt).toLocaleString()}
                      className="text-overline font-normal text-gray-captionGray"
                    >
                      {formatRelativeTime(comment.createdAt)}
                    </time>
                  </div>
                  <p className="m-0 whitespace-pre-line break-words text-caption text-navy-500">
                    {comment.body}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
