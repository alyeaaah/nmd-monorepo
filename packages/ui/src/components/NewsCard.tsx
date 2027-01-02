import type { ReactNode } from "react";
import { imageResizerDimension } from "../utils/image";

export type NewsCardProps = {
  tag: string;
  date: string;
  title: string;
  excerpt: string;
  href?: string;
  imageUrl?: string;
  imageAlt?: string | null;
  imageCredit?: string | null;
  aiAssisted?: boolean;
  compact?: boolean;
  thumbnailAction?: ReactNode;
  /** Opt-in public reader colors; dashboard visuals remain unchanged. */
  readerTheme?: boolean;
  renderLink?: (props:{href:string;className:string;"aria-label":string;children:ReactNode})=>ReactNode;
};

export function NewsCard({ tag, date, title, excerpt, href = "#news", imageUrl, imageAlt, aiAssisted, compact = false, thumbnailAction, readerTheme = false, renderLink }: NewsCardProps) {
  const resolvedImage = imageUrl ? imageResizerDimension(imageUrl, compact ? 480 : 720, "w") : null;
  const linkProps = {
    href,
    className: `block rounded underline-offset-4 hover:text-brand-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${readerTheme ? "dark:hover:text-reader-accent" : ""}`,
    "aria-label": `Read more: ${title}`,
    children: title,
  };
  return (
    <article className={`min-w-0 border-b border-neutral-200 pb-5 ${readerTheme ? "dark:border-reader-border" : ""} ${compact ? "grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-3 sm:gap-4" : "flex flex-col gap-3"}`}>
      <div className="relative min-w-0">
        {resolvedImage ? (
          <img loading="lazy" decoding="async" src={resolvedImage} alt={imageAlt?.trim() || ""} className={`block w-full rounded-xl object-cover ${compact ? "aspect-square sm:aspect-[4/3]" : "aspect-[16/10]"}`} />
        ) : (
          <div aria-hidden="true" className={`grid w-full place-items-center rounded-xl bg-neutral-100 px-2 text-center text-caption text-neutral-600 ${readerTheme ? "dark:bg-reader-surface dark:text-reader-muted" : ""} ${compact ? "aspect-square sm:aspect-[4/3]" : "aspect-[16/10]"}`}>No image available</div>
        )}
        {thumbnailAction ? <div className="absolute bottom-0 right-0">{thumbnailAction}</div> : null}
      </div>
      <div className="min-w-0">
        <div className={`mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-inter text-caption text-neutral-600 ${readerTheme ? "dark:text-reader-muted" : ""}`}>
          <span className={`break-words font-semibold text-brand-600 ${readerTheme ? "dark:text-reader-accent" : ""}`}>{tag}</span>
          <time>{date}</time>
          {aiAssisted ? <span className={`font-semibold text-neutral-800 ${readerTheme ? "dark:text-reader-text" : ""}`}>AI-assisted</span> : null}
        </div>
        <h3 className={`m-0 break-words font-manrope font-bold text-neutral-900 ${readerTheme ? "dark:text-reader-text" : ""} ${compact ? "text-heading-7" : "text-heading-6"}`}>{renderLink ? renderLink(linkProps) : <a {...linkProps} />}</h3>
        <p className={`mb-0 mt-2 break-words font-inter text-body-sm text-neutral-600 ${readerTheme ? "dark:text-reader-muted" : ""} ${compact ? "line-clamp-2" : "line-clamp-3"}`}>{excerpt}</p>
      </div>
    </article>
  );
}
