/** The supplied NMDC master mark, combined with its coral .FEED lockup. */
export function BrandMark({ inverse = false }: { inverse?: boolean }) {
  return (
    <span
      className="inline-flex w-32 shrink-0 items-center sm:w-36"
      role="img"
      aria-label="NMDC Feed"
    >
      {!inverse && (
        <img
          src="/brand/nmdc-feed-light.svg"
          alt=""
          aria-hidden="true"
          width={736}
          height={246}
          className="block h-auto w-full dark:hidden"
        />
      )}
      <img
        src="/brand/nmdc-feed-night.svg"
        alt=""
        aria-hidden="true"
        width={736}
        height={246}
        className={
          inverse ? "block h-auto w-full" : "hidden h-auto w-full dark:block"
        }
      />
    </span>
  );
}
