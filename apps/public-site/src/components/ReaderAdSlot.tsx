export type ReaderAdPlacement = "home-after-headlines" | "article-after-lede";

/** Dormant design-only slot. Container queries select a fitting size on the
 * first paint; normal rendering reserves no space and makes no requests. */
export function ReaderAdSlot({
  placement,
  preview = false,
}: {
  placement: ReaderAdPlacement;
  preview?: boolean;
}) {
  if (!preview) return null;
  const home = placement === "home-after-headlines";
  const mobile = home
    ? "[@container_(min-width:320px)]:flex [@container_(min-width:970px)]:hidden"
    : "[@container_(min-width:320px)]:flex [@container_(min-width:728px)]:hidden";
  const wide = home
    ? "[@container_(min-width:970px)]:flex"
    : "[@container_(min-width:728px)]:flex";
  const label = "Ruang iklan (pratinjau desain)";
  return (
    <div
      data-ad-placement={placement}
      className="min-w-0 [container-type:inline-size]"
    >
      <div className={`hidden justify-center py-5 ${mobile}`}>
        <div className="flex h-[100px] w-[320px] shrink-0 items-center justify-center rounded-lg border border-dashed border-reader-border bg-reader-surface px-3 text-center text-caption text-reader-muted">
          {label}
        </div>
      </div>
      <div className={`hidden justify-center py-5 ${wide}`}>
        <div
          className={`flex h-[90px] shrink-0 items-center justify-center rounded-lg border border-dashed border-reader-border bg-reader-surface text-center text-caption text-reader-muted ${home ? "w-[970px]" : "w-[728px]"}`}
        >
          {label}
        </div>
      </div>
    </div>
  );
}
