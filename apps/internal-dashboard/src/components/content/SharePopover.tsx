import type { ReactElement } from "react";
import { LinkOutlined, WhatsAppOutlined } from "@ant-design/icons";
import { Popover, message } from "antd";
import { Button } from "@repo/ui";

type SharePopoverProps = {
  /** Absolute URL to share. */
  url: string;
  /** Used as the WhatsApp message prefix. */
  title: string;
  /** Show the WhatsApp option (HCP-facing shares). */
  whatsApp?: boolean;
  copySuccessMessage?: string;
  /** The trigger element (a Button). */
  children: ReactElement;
};

/** Share menu used across HCP content: WhatsApp + Copy Link. */
export function SharePopover({
  url,
  title,
  whatsApp = true,
  copySuccessMessage = "Link copied",
  children,
}: SharePopoverProps) {
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      message.success(copySuccessMessage);
    } catch {
      message.error("Unable to copy the link. Please try again.");
    }
  }

  function openWhatsApp() {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  return (
    <Popover
      trigger="click"
      content={
        <div className="grid gap-1">
          {whatsApp && (
            <Button
              variant="ghost"
              icon={<WhatsAppOutlined className="text-green-500" />}
              onClick={openWhatsApp}
            >
              WhatsApp
            </Button>
          )}
          <Button variant="ghost" icon={<LinkOutlined />} onClick={() => void copyLink()}>
            Copy Link
          </Button>
        </div>
      }
    >
      {children}
    </Popover>
  );
}
