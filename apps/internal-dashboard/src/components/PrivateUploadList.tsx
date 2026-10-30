import { CloseOutlined, FileTextOutlined } from "@ant-design/icons";
import { Button } from "@repo/ui/button";
import { Progress } from "antd";
import type { PrivateUploadItem } from "../hooks/usePrivateAttachmentUploads";

function formatBytes(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Files being attached to a message: progress, errors and remove. */
export function PrivateUploadList({
  items,
  onRemove,
}: {
  items: PrivateUploadItem[];
  onRemove: (id: string) => void;
}) {
  if (!items.length) return null;

  return (
    <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex min-w-0 items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-navy-50 text-navy-500">
            <FileTextOutlined />
          </span>
          <div className="min-w-0 flex-1">
            <p
              className="truncate text-body-sm font-semibold text-navy-500"
              title={item.file.name}
            >
              {item.file.name}
            </p>
            {item.status === "uploading" ? (
              <Progress
                percent={item.progress}
                size="small"
                showInfo={false}
                className="!m-0"
              />
            ) : (
              <p
                className={`text-caption ${item.status === "error" ? "text-brand-500" : "text-gray-captionGray"}`}
              >
                {item.status === "error"
                  ? item.error
                  : formatBytes(item.file.size)}
              </p>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            shape="circle"
            aria-label={`Remove ${item.file.name}`}
            icon={<CloseOutlined />}
            onClick={() => onRemove(item.id)}
          />
        </li>
      ))}
    </ul>
  );
}
