import { imageResizerDimension } from "../utils/image";

export type NewsCardProps = {
  tag: string;
  date: string;
  title: string;
  excerpt: string;
  href?: string;
  imageUrl?: string;
};

export function NewsCard({ tag, date, title, excerpt, href = "#news", imageUrl }: NewsCardProps) {
  const resolvedImage = imageUrl ? imageResizerDimension(imageUrl, 300, "w") : null;
  return (
    <article className="overflow-hidden rounded-lg border border-[#17304d1a] bg-white shadow-[0_16px_38px_rgba(23,48,77,0.07)]">
      {resolvedImage ? (
        <img loading="lazy" decoding="async" src={resolvedImage} alt={title} className="w-full h-auto aspect-video object-cover" />
      ) : (
        <div aria-hidden="true" className="grid aspect-video w-full place-items-center bg-[#e8eef3] text-sm font-medium text-[#64748b]">No image available</div>
      )}
      <div className="p-4">
        <div className="mb-3 flex items-center justify-between gap-3 text-[11px] text-[#8b9bb0]">
          <span className="border border-[#64748b] rounded-lg px-[7px] py-1 uppercase font-manrope font-bold text-[11.5px] leading-[19.55px] tracking-[1.84px]">{tag}</span>
          <time className="font-inter text-[15px]">{date}</time>
        </div>
        <h3 className="font-manrope font-bold text-[20px] leading-[28px] text-[#071a2b]">{title}</h3>
        <p className="mt-2 mb-3.5 font-inter font-normal text-[15px] leading-[24.38px] text-gray-captionGray line-clamp-4 text-ellipsis">{excerpt}</p>
        <a className="ds-btn-link font-inter font-semibold text-[14.5px] leading-[24.65px]" href={href}>Read More</a>
      </div>
    </article>
  );
}
