interface CardGridSkeletonProps {
  count?: number;
  variant?: "journal" | "premium" | "space";
}

export function CardGridSkeleton({
  count = 6,
  variant = "journal",
}: CardGridSkeletonProps) {
  return (
    <div role="status" aria-label="Loading cards" aria-busy="true">
      <span className="sr-only">Loading…</span>
      <div
        className={
          variant === "space"
            ? "grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
            : "grid gap-7 md:grid-cols-2 xl:grid-cols-3"
        }
      >
        {Array.from({ length: count }, (_, index) => (
          <div
            key={index}
            aria-hidden="true"
            className="overflow-hidden rounded-xl border border-slate-200 bg-white motion-safe:animate-pulse"
          >
            {variant !== "journal" && (
              <div
                className={
                  variant === "space"
                    ? "aspect-[2/1] bg-slate-200"
                    : "h-[178px] bg-slate-200"
                }
              />
            )}
            <div className="grid min-h-[242px] content-start gap-4 p-6">
              <div className="h-5 w-1/3 rounded-full bg-slate-200" />
              <div className="h-6 w-5/6 rounded bg-slate-200" />
              <div className="space-y-2">
                <div className="h-4 rounded bg-slate-100" />
                <div className="h-4 rounded bg-slate-100" />
                <div className="h-4 w-2/3 rounded bg-slate-100" />
              </div>
              <div className="h-4 w-1/2 rounded bg-slate-200" />
              <div className="h-4 w-1/3 rounded bg-slate-100" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
