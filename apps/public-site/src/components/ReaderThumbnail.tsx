"use client";
import { useEffect, useRef, useState } from "react";
import { imageResizerDimension } from "@repo/ui/utils/image";
import { ReaderEmptyState } from "./ReaderEmptyState";
import { ShareArticleButton } from "@/app/news/[slug]/ShareArticleButton";

export function ReaderThumbnail({
  imageUrl,
  alt,
  title,
  url,
  compact = false,
  responsiveCompact = false,
  visual = false,
  lead = false,
}: {
  imageUrl?: string;
  alt?: string | null;
  title: string;
  url?: string;
  compact?: boolean;
  responsiveCompact?: boolean;
  visual?: boolean;
  lead?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  // A failed request can complete before the client attaches onError.
  useEffect(() => {
    const image = imageRef.current;
    if (imageUrl && image?.complete && image.naturalWidth === 0)
      setFailed(imageUrl);
  }, [imageUrl]);
  const hasImage = Boolean(imageUrl && failed !== imageUrl);
  return (
    <div className="relative min-w-0">
      <div
        className={`relative grid w-full place-items-center overflow-hidden rounded-2xl ${hasImage ? "bg-transparent" : "bg-reader-surface"} text-caption text-reader-muted ${compact ? "aspect-square sm:aspect-[4/3]" : responsiveCompact ? "aspect-square sm:aspect-[16/10]" : lead ? "aspect-[16/9]" : "aspect-[16/10]"} ${url ? `[mask-position:center,bottom_right] [mask-repeat:no-repeat] [mask-composite:exclude] ${compact ? "[mask-image:linear-gradient(black,black),url(/brand/reader-notch-small.svg)] [mask-size:100%_100%,59px_59px]" : lead ? "[mask-image:linear-gradient(black,black),url(/brand/reader-notch-large.svg)] [mask-size:100%_100%,68px_68px]" : "[mask-image:linear-gradient(black,black),url(/brand/reader-notch.svg)] [mask-size:100%_100%,68px_68px]"}` : ""} ${url && responsiveCompact ? "max-sm:[mask-image:linear-gradient(black,black),url(/brand/reader-notch-small.svg)] max-sm:[mask-size:100%_100%,59px_59px]" : ""}`}
      >
        {imageUrl && hasImage ? (
          <img
            ref={imageRef}
            src={imageResizerDimension(
              imageUrl,
              lead ? 1200 : compact ? 480 : 720,
              "w",
            )}
            onError={() => setFailed(imageUrl)}
            alt={alt?.trim() ?? ""}
            loading={lead ? "eager" : "lazy"}
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : null}
      </div>
      {!hasImage && (
        <div
          className={`pointer-events-none absolute inset-0 ${compact ? "bottom-12" : responsiveCompact ? "max-sm:bottom-12" : ""}`}
        >
          <ReaderEmptyState
            compact
            icon="image"
            kind={imageUrl ? "unavailable" : "empty"}
            title="Gambar belum tersedia"
            description={
              failed === imageUrl && alt?.trim() ? alt.trim() : undefined
            }
            className={`!border-0 !bg-transparent !p-2 ${compact ? "[&>span]:hidden" : responsiveCompact ? "max-sm:[&>span]:hidden" : ""} ${failed === imageUrl && alt?.trim() ? (compact ? "[&>p:last-child]:sr-only" : responsiveCompact ? "max-sm:[&>p:last-child]:sr-only" : "") : ""}`}
          />
        </div>
      )}
      {url && (
        <div className="absolute bottom-0 right-0">
          <ShareArticleButton
            title={title}
            url={url}
            compact
            small={compact}
            responsiveSmall={responsiveCompact}
            align={compact ? "left" : "right"}
            visual={visual}
          />
        </div>
      )}
    </div>
  );
}
