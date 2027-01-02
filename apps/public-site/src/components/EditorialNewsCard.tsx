import type { NewsCardProps } from "@repo/ui/news-card";
import { absoluteUrl } from "@/lib/seo";
import { ReaderThumbnail } from "./ReaderThumbnail";

/** Keep article links separate from the independent share action. */
export function EditorialNewsCard({
  visual = false,
  mobileCompact = false,
  featured = false,
  ...props
}: NewsCardProps & {
  visual?: boolean;
  mobileCompact?: boolean;
  featured?: boolean;
}) {
  const href = props.href ?? "/news";
  const linkProps = {
    href,
    className:
      "block rounded underline-offset-4 hover:underline hover:text-reader-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-reader-focus",
    "aria-label": `Baca: ${props.title}`,
    children: props.title,
  };
  return (
    <article
      data-reader-reveal={featured ? undefined : ""}
      className={`min-w-0 border-b border-reader-border pb-4 ${featured ? "flex flex-col gap-5 md:grid md:grid-cols-2 md:items-center" : props.compact ? "grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-3" : mobileCompact ? "grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 sm:flex sm:flex-col" : "flex flex-col gap-3"}`}
    >
      <div>
        <ReaderThumbnail
          imageUrl={props.imageUrl}
          alt={props.imageAlt}
          title={props.title}
          url={props.href ? absoluteUrl(href) : undefined}
          compact={props.compact}
          responsiveCompact={mobileCompact}
          visual={visual}
          lead={featured}
        />
        {props.imageCredit && (
          <p className="mt-1 text-caption text-reader-muted">
            {props.imageCredit}
          </p>
        )}
      </div>
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-caption text-reader-muted">
          <span className="font-semibold text-reader-accent">
            {visual ? "Foto" : props.tag}
          </span>
          <time>{props.date}</time>
          {props.aiAssisted && (
            <span className="font-semibold text-reader-text">Dibantu AI</span>
          )}
        </div>
        <h3
          className={`m-0 break-words font-display font-bold text-reader-text ${featured ? "text-heading-3" : props.compact ? "text-heading-7" : "text-heading-6"}`}
        >
          {props.renderLink ? (
            props.renderLink(linkProps)
          ) : (
            <a {...linkProps} />
          )}
        </h3>
        <p
          className={`mb-0 mt-2 break-words text-body-sm text-reader-muted ${props.compact ? "line-clamp-2" : "line-clamp-3"}`}
        >
          {props.excerpt}
        </p>
      </div>
    </article>
  );
}
