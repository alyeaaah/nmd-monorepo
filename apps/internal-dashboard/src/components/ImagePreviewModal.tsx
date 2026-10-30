import { DownloadOutlined } from "@ant-design/icons";
import { Button } from "@repo/ui/button";
import { Modal, Spin } from "antd";
import { useEffect, useState, type ReactNode } from "react";

export type ImagePreviewModalProps = {
  open: boolean;
  /** Image URL. While undefined (e.g. a signed link still loading) a spinner shows. */
  src?: string;
  /** Shown as the modal title and the image's alt text. */
  title: string;
  onClose: () => void;
  /** Adds a Download button to the footer. */
  onDownload?: () => void;
  downloading?: boolean;
  /** Extra footer content, placed before the Download button. */
  footer?: ReactNode;
};

/**
 * Full-size preview of one image in a modal.
 *
 *   <ImagePreviewModal open={open} src={url} title="scan.png"
 *     onClose={() => setOpen(false)} onDownload={download} />
 */
export function ImagePreviewModal({
  open,
  src,
  title,
  onClose,
  onDownload,
  downloading = false,
  footer,
}: ImagePreviewModalProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  const hasFooter = Boolean(footer || onDownload);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={<span className="block truncate pr-8">{title}</span>}
      // Shrink-wrap the image, capped at 80% of the viewport in both directions.
      width="fit-content"
      className="!max-w-[80vw] min-w-[min(360px,80vw)] !pb-0"
      centered
      destroyOnHidden
      footer={
        hasFooter ? (
          <div className="flex flex-wrap justify-end gap-2">
            {footer}
            {onDownload ? (
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="!px-4 font-sans"
                icon={<DownloadOutlined />}
                loading={downloading}
                onClick={onDownload}
              >
                Download
              </Button>
            ) : null}
          </div>
        ) : null
      }
    >
      <div className="relative grid min-h-[240px] place-items-center overflow-hidden rounded-lg bg-slate-100">
        {failed ? (
          <span className="p-8 text-body-sm text-gray-captionGray">
            This image could not be loaded.
          </span>
        ) : (
          <>
            {!src || !loaded ? <Spin className="absolute" /> : null}
            {src ? (
              <img
                src={src}
                alt={title}
                onLoad={() => setLoaded(true)}
                onError={() => setFailed(true)}
                // Viewport-based caps (not %): the modal takes its width from
                // the image. 48px = modal side padding; 150px = title + footer.
                className={`h-auto max-h-[calc(80vh-150px)] w-auto max-w-[calc(80vw-48px)] object-contain ${loaded ? "" : "invisible"}`}
              />
            ) : null}
          </>
        )}
      </div>
    </Modal>
  );
}
