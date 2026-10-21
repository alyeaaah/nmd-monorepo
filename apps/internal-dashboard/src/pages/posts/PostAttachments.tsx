import { Button } from "@repo/ui";
import { DeleteOutlined, FilePdfOutlined } from "@ant-design/icons";
import { Image } from "antd";
import type { PostAttachmentInput } from "@repo/shared-schema";
import { formatFileSize, groupPostAttachments } from "./postHelpers";

export type AttachmentPreview = Omit<PostAttachmentInput, "publicId"> & {
  publicId: string | null;
  id: string;
};
export function PostAttachments({
  attachments,
  onRemove,
}: {
  attachments: AttachmentPreview[];
  onRemove?: (id: string) => void;
}) {
  const { images, pdfs } = groupPostAttachments(attachments);
  const removeButton = (file: AttachmentPreview) =>
    onRemove ? (
      <Button
        variant="danger"
        aria-label={`Remove ${file.fileName}`}
        className="!bg-red-50"
        icon={<DeleteOutlined />}
        onClick={() => onRemove(file.id)}
      />
    ) : null;
  return (
    <div className="space-y-5">
      {images.length > 0 && (
        <Image.PreviewGroup>
          <div
            className={`grid gap-4 ${onRemove ? "max-w-xl grid-cols-2" : "max-w-3xl grid-cols-1 sm:grid-cols-2"}`}
          >
            {images.map((file) => (
              <div
                key={file.id}
                className="relative overflow-hidden rounded-lg bg-slate-50"
              >
                <Image
                  src={file.url}
                  alt={file.fileName}
                  width="100%"
                  className="!aspect-video !object-cover"
                />
                {onRemove && (
                  <div className="absolute right-2 top-2">
                    {removeButton(file)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Image.PreviewGroup>
      )}
      {pdfs.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {pdfs.map((file) => (
            <div
              key={file.id}
              className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <FilePdfOutlined className="rounded-lg bg-blue-50 p-3 text-2xl text-navy-500" />
              <div className="min-w-0 flex-1">
                <a
                  className="block truncate font-display font-semibold text-navy-500"
                  href={file.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {file.fileName}
                </a>
                <span className="text-sm text-slate-500">
                  {formatFileSize(file.sizeBytes)}
                </span>
              </div>
              {removeButton(file)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
