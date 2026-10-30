import { FileTextOutlined, PictureOutlined } from "@ant-design/icons";
import { Button } from "@repo/ui/button";
import { message } from "antd";
import { useState } from "react";
import type {
  SafetyAttachmentDownloadDto,
  SafetyReportAttachmentDto,
} from "@repo/shared-schema/v1";
import { toDashboardApiError } from "../hooks/roles/apiError";
import { ImagePreviewModal } from "./ImagePreviewModal";

const IMAGE_FORMATS = new Set(["png", "jpg"]);

function formatBytes(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Privately stored files. Each click asks the API for a fresh short-lived
 * link: images open in the preview modal, other files download.
 *
 *   <PrivateAttachmentList attachments={files}
 *     getDownloadLink={(id) => createDownload(reportId, id)} />
 */
export function PrivateAttachmentList({
  attachments,
  getDownloadLink,
}: {
  attachments: SafetyReportAttachmentDto[];
  getDownloadLink: (
    attachmentId: string,
  ) => Promise<SafetyAttachmentDownloadDto>;
}) {
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    attachment: SafetyReportAttachmentDto;
    url?: string;
  } | null>(null);

  if (!attachments.length) return null;

  const download = async (attachment: SafetyReportAttachmentDto) => {
    setOpeningId(attachment.id);
    try {
      const link = await getDownloadLink(attachment.id);
      // Served as an attachment, so the page does not navigate away.
      window.location.assign(link.url);
    } catch (error) {
      message.error(toDashboardApiError(error).message);
    } finally {
      setOpeningId(null);
    }
  };

  const open = async (attachment: SafetyReportAttachmentDto) => {
    if (!IMAGE_FORMATS.has(attachment.format)) {
      await download(attachment);
      return;
    }
    setPreview({ attachment });
    try {
      const link = await getDownloadLink(attachment.id);
      setPreview((current) =>
        current?.attachment.id === attachment.id
          ? { attachment, url: link.url }
          : current,
      );
    } catch (error) {
      setPreview(null);
      message.error(toDashboardApiError(error).message);
    }
  };

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {attachments.map((attachment) => (
          <Button
            key={attachment.id}
            variant="ghost"
            disabled={openingId === attachment.id}
            title={`${attachment.fileName} (${formatBytes(attachment.bytes)})`}
            aria-label={`${IMAGE_FORMATS.has(attachment.format) ? "Preview" : "Download"} ${attachment.fileName}`}
            onClick={() => void open(attachment)}
            className="!flex !h-auto !min-w-0 !justify-start !gap-3 !rounded-lg !border !border-slate-200 !bg-white !px-3 !py-2 !text-left !font-normal hover:!bg-white"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-navy-50 text-navy-500">
              {IMAGE_FORMATS.has(attachment.format) ? (
                <PictureOutlined />
              ) : (
                <FileTextOutlined />
              )}
            </span>
            <span className="grid min-w-0">
              <span className="truncate text-body-sm font-semibold text-navy-500">
                {attachment.fileName}
              </span>
              <span className="text-caption text-gray-captionGray">
                {formatBytes(attachment.bytes)}
              </span>
            </span>
          </Button>
        ))}
      </div>

      <ImagePreviewModal
        open={preview !== null}
        src={preview?.url}
        title={preview?.attachment.fileName ?? ""}
        onClose={() => setPreview(null)}
        downloading={preview ? openingId === preview.attachment.id : false}
        onDownload={
          preview ? () => void download(preview.attachment) : undefined
        }
      />
    </>
  );
}
