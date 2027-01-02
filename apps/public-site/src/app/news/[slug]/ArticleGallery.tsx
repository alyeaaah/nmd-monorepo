"use client";

import { Button } from "@repo/ui/button";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export type PublicGalleryPhoto = {
  url?: string;
  altText: string;
  caption: string;
  credit: string;
};

function PhotoFrame({ photo, failed, onError }: {
  photo: PublicGalleryPhoto;
  failed: boolean;
  onError: () => void;
}) {
  const image = useRef<HTMLImageElement>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const loaded = dimensions !== null;
  function recordDimensions(element: HTMLImageElement) {
    const { naturalWidth: width, naturalHeight: height } = element;
    if (width > 0 && height > 0) {
      setDimensions(previous => previous?.width === width && previous.height === height ? previous : { width, height });
    }
  }

  // A cached image may complete before hydration attaches its event handler.
  useEffect(() => {
    if (image.current?.complete) {
      if (image.current.naturalWidth > 0) recordDimensions(image.current);
      else onError();
    }
  }, [onError]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-reader-surface">
      {!photo.url || failed ? (
        <div className="absolute inset-0 grid place-content-center gap-1 overflow-auto p-4 text-center text-body-sm text-reader-text">
          <span className="font-semibold">Photo unavailable</span>
          <span className="break-words [overflow-wrap:anywhere]">{photo.altText}</span>
        </div>
      ) : (
        <>
          {!loaded ? (
            <span aria-hidden="true" className="absolute inset-0 grid place-items-center text-body-sm text-reader-muted">Loading photo…</span>
          ) : null}
          {/* The DTO has no intrinsic dimensions. Reserve a responsive display
              frame and contain the actual image, without inventing its size. */}
          <img
            ref={image}
            src={photo.url}
            alt={photo.altText}
            loading="lazy"
            decoding="async"
            width={dimensions?.width}
            height={dimensions?.height}
            referrerPolicy="no-referrer"
            className="relative block h-full w-full object-contain"
            onLoad={event => recordDimensions(event.currentTarget)}
            onError={onError}
          />
        </>
      )}
    </div>
  );
}

const controlStyle = "!h-auto min-h-11 !min-w-0 !px-3 !py-2 !text-body-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 aria-disabled:cursor-default aria-disabled:opacity-60 aria-disabled:hover:bg-transparent";

export function ArticleGallery({ photos }: { photos: PublicGalleryPhoto[] }) {
  const heading = useId();
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<Set<number>>(() => new Set());
  const count = photos.length;
  const position = Math.min(index, Math.max(0, count - 1));
  const photo = photos[position];
  const markFailed = useCallback(() => {
    setFailed(previous => previous.has(position) ? previous : new Set(previous).add(position));
  }, [position]);

  function move(step: number) {
    setIndex(previous => Math.min(count - 1, Math.max(0, previous + step)));
  }

  function handleKeys(event: KeyboardEvent<HTMLElement>) {
    // Only focused gallery controls/region respond. Tab and page-level keyboard
    // navigation are never trapped; native Enter/Space already activate buttons.
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || count < 2) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      move(event.key === "ArrowLeft" ? -1 : 1);
    }
  }

  if (!photo) return null;

  return (
    <section aria-labelledby={heading} className="mt-8 min-w-0 max-w-full !animate-none" onKeyDown={handleKeys}>
      <h2 id={heading} className="mb-3 mt-0 text-lg font-semibold text-reader-text">Photo gallery</h2>
      {/* Keep controls above potentially long captions so the current photo
          remains close to the focused control on a narrow screen. */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {count > 1 ? (
          <Button type="button" variant="outline" size="md" className={controlStyle} aria-label="Previous photo" aria-disabled={position === 0} onClick={() => move(-1)}>Previous</Button>
        ) : null}
        <p role="status" aria-atomic="true" className="m-0 text-body-sm font-medium text-reader-text">Photo {position + 1} of {count}</p>
        {count > 1 ? (
          <Button type="button" variant="outline" size="md" className={controlStyle} aria-label="Next photo" aria-disabled={position === count - 1} onClick={() => move(1)}>Next</Button>
        ) : null}
      </div>
      <figure className="m-0 min-w-0 max-w-full">
        <PhotoFrame
          key={position}
          photo={photo}
          failed={failed.has(position)}
          onError={markFailed}
        />
        <figcaption className="mt-2 min-w-0 break-words text-body-sm leading-relaxed text-reader-text [overflow-wrap:anywhere]">
          <p className="m-0 whitespace-pre-wrap">{photo.caption}</p>
          <p className="mb-0 mt-1 text-reader-muted">Credit: {photo.credit}</p>
        </figcaption>
      </figure>
    </section>
  );
}
