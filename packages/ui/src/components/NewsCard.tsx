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
  aiAssisted?: boolean;
  renderLink?: (props:{href:string;className:string;"aria-label":string;children:ReactNode})=>ReactNode;
};

export function NewsCard({ tag, date, title, excerpt, href = "#news", imageUrl, imageAlt, aiAssisted, renderLink }: NewsCardProps) {
  const resolvedImage = imageUrl ? imageResizerDimension(imageUrl, 300, "w") : null;
  const linkProps={href,className:"ds-btn-link font-inter font-semibold text-[14.5px] leading-[24.65px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2","aria-label":`Read more: ${title}`,children:"Read More"};
  return (
    <article className="min-w-0 overflow-hidden rounded-lg border border-[#17304d1a] bg-white shadow-[0_16px_38px_rgba(23,48,77,0.07)]">
      {resolvedImage ? (
        <img loading="lazy" decoding="async" src={resolvedImage} alt={imageAlt?.trim() || ""} className="w-full h-auto aspect-video object-cover" />
      ) : (
        <div aria-hidden="true" className="grid aspect-video w-full place-items-center bg-[#e8eef3] text-sm font-medium text-[#64748b]">No image available</div>
      )}
      <div className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#526276]">
          <span className="border border-[#64748b] rounded-lg px-[7px] py-1 break-words uppercase font-manrope font-bold text-[11.5px] leading-[19.55px] tracking-[1.84px]">{tag}</span>
          <time className="font-inter text-[15px]">{date}</time>
        </div>
        {aiAssisted?<p className="mb-2 text-caption font-semibold text-navy-500">AI-assisted</p>:null}
        <h3 className="break-words font-manrope font-bold text-[20px] leading-[28px] text-[#071a2b]">{title}</h3>
        <p className="mt-2 mb-3.5 font-inter font-normal text-[15px] leading-[24.38px] text-gray-captionGray line-clamp-4 text-ellipsis">{excerpt}</p>
        {renderLink ? renderLink(linkProps) : <a {...linkProps} />}
      </div>
    </article>
  );
}
