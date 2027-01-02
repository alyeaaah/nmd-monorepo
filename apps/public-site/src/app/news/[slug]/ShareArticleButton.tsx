"use client";

import { ShareAltOutlined } from "@ant-design/icons";
import { Button } from "@repo/ui/button";
import { useRef, useState } from "react";

type Props = {
  title: string;
  url: string;
  compact?: boolean;
  small?: boolean;
  responsiveSmall?: boolean;
  visual?: boolean;
  align?: "left" | "right";
};

export function ShareArticleButton({
  title,
  url,
  compact = false,
  small = false,
  responsiveSmall = false,
  visual = false,
  align = "right",
}: Props) {
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<"idle" | "copied" | "manual">("idle");

  async function share() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setResult("idle");
    try {
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({ title, url });
          return;
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") return;
        }
      }
      try {
        await navigator.clipboard.writeText(url);
        setResult("copied");
      } catch {
        setResult("manual");
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <div className={compact ? "relative" : "grid min-w-0 gap-2"}>
      <Button
        variant={compact ? "text" : "primary"}
        size="lg"
        shape="default"
        icon={<ShareAltOutlined aria-hidden="true" />}
        aria-label={compact ? "Bagikan: " + title : "Bagikan artikel"}
        aria-disabled={busy}
        aria-busy={busy}
        onClick={() => void share()}
        className={
          compact
            ? "!relative !z-10 !h-11 !w-11 !min-w-11 !rounded-xl !border-0 !p-0 !shadow-none !bg-reader-text !text-reader-background dark:!bg-white dark:!text-reader-on-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-reader-focus focus-visible:outline-offset-2"
            : "!h-11 !rounded-xl !px-4 !text-body-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        }
      >
        {compact ? null : "Bagikan artikel"}
      </Button>
      <div
        className={
          compact && result !== "idle"
            ? [
                "absolute bottom-14",
                align === "left" ? "left-0" : "right-0",
                responsiveSmall && align !== "left" ? "max-sm:left-0 max-sm:right-auto" : "",
                "z-20 w-48 max-w-[calc(100vw-3rem)] rounded-lg border border-reader-border bg-reader-background p-3 shadow-lg",
              ].join(" ")
            : compact
              ? "sr-only"
              : "min-w-0"
        }
      >
        <span role="status" className="text-body-sm text-reader-text">
          {result === "copied"
            ? "Tautan artikel disalin."
            : result === "manual"
              ? "Salin tautan secara manual di bawah."
              : ""}
        </span>
        {result === "manual" && (
          <label className="grid min-w-0 max-w-full gap-1 text-body-sm text-reader-text">
            URL artikel
            <input
              readOnly
              value={url}
              onFocus={(event) => event.currentTarget.select()}
              className="w-full min-w-0 max-w-full rounded border border-reader-border bg-reader-background px-2 py-2 focus-visible:outline focus-visible:outline-2"
            />
          </label>
        )}
      </div>
    </div>
  );
}
