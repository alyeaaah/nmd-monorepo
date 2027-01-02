/** The supplied NMDC Feed wordmark is square with generous white space.
 * Keep the original image unchanged; frame the wordmark at reading size. */
export function BrandMark() {
  return (
    <span className="relative inline-flex h-12 w-32 shrink-0 overflow-hidden rounded bg-white">
      <img src="/brand/nmdc-feed.jpeg" width={160} height={160} alt="NMDC Feed logo"
        className="!absolute !left-1/2 !top-1/2 !h-40 !w-40 !max-w-none -translate-x-1/2 -translate-y-1/2" />
    </span>
  );
}
