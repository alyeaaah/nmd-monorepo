"use client";

import { ShareAltOutlined } from "@ant-design/icons";
import { Button } from "@repo/ui/button";
import { useRef, useState } from "react";

type Props = { title: string; url: string };

export function ShareArticleButton({ title, url }: Props) {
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
    <div className="mt-4 grid min-w-0 gap-2">
      <div>
        <Button
          variant="outline"
          icon={<ShareAltOutlined aria-hidden="true" />}
          aria-label="Share article"
          aria-disabled={busy}
          aria-busy={busy}
          onClick={() => void share()}
          className="min-h-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          Share article
        </Button>
      </div>
      <span role="status" className="text-sm text-navy-500">
        {result === "copied" ? "Article link copied." : result === "manual" ? "Copy the link manually below." : ""}
      </span>
      {result === "manual" && (
        <label className="grid min-w-0 max-w-full gap-1 text-sm text-navy-500">
          Canonical article URL
          <input
            readOnly
            value={url}
            onFocus={(event) => event.currentTarget.select()}
            className="w-full min-w-0 max-w-full rounded border border-slate-300 px-3 py-2 focus-visible:outline focus-visible:outline-2"
          />
        </label>
      )}
    </div>
  );
}
