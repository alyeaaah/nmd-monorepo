"use client";

import { ShareAltOutlined } from "@ant-design/icons";
import { Button } from "@repo/ui/button";
import { useRef, useState } from "react";

type Props = { title: string; url: string; compact?: boolean; small?: boolean; responsiveSmall?: boolean; visual?: boolean; align?: "left" | "right" };

export function ShareArticleButton({ title, url, compact = false, small = false, responsiveSmall = false, visual = false, align = "right" }: Props) {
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
          // Closing the native share sheet is not an error or a copy request.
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
        aria-label={compact ? `Bagikan: ${title}` : "Bagikan artikel"}
        aria-disabled={busy}
        aria-busy={busy}
        onClick={() => void share()}
        className={compact
          ? `!h-11 !w-11 !min-w-11 !rounded-xl !border-0 !px-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-reader-focus focus-visible:outline-offset-2 ${small?"!bg-transparent [&_svg]:rounded-lg [&_svg]:bg-neutral-900 [&_svg]:p-2 [&_svg]:!h-8 [&_svg]:!w-8 !text-white":"!bg-neutral-900 !text-white"} ${responsiveSmall?"max-sm:!bg-transparent max-sm:[&_svg]:rounded-lg max-sm:[&_svg]:bg-neutral-900 max-sm:[&_svg]:p-2 max-sm:[&_svg]:!h-8 max-sm:[&_svg]:!w-8":""} ${visual?"!bg-reader-text dark:!bg-white dark:!text-reader-on-secondary":""}`
          : "!h-11 !rounded-xl !px-4 !text-body-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"}
      >
        {compact ? null : "Bagikan artikel"}
      </Button>
      <div className={compact && result !== "idle" ? `absolute bottom-14 ${align === "left" ? "left-0" : "right-0"} ${responsiveSmall && align !== "left" ? "max-sm:left-0 max-sm:right-auto" : ""} z-20 w-48 max-w-[calc(100vw-3rem)] rounded-lg border border-neutral-200 bg-white dark:border-reader-border dark:bg-reader-surface p-3 shadow-lg` : compact ? "sr-only" : "min-w-0"}>
        <span role="status" className="text-body-sm text-neutral-800 dark:text-reader-text">
          {result === "copied" ? "Tautan artikel disalin." : result === "manual" ? "Salin tautan secara manual di bawah." : ""}
        </span>
        {result === "manual" && (
          <label className="grid min-w-0 max-w-full gap-1 text-body-sm text-neutral-900 dark:text-reader-text">
            URL artikel
            <input
              readOnly
              value={url}
              onFocus={(event) => event.currentTarget.select()}
              className="w-full min-w-0 max-w-full rounded border border-neutral-300 dark:border-reader-border dark:bg-reader-surface px-2 py-2 focus-visible:outline focus-visible:outline-2"
            />
          </label>
        )}
      </div>
    </div>
  );
}
