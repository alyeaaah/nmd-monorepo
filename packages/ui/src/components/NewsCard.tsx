import { PlaceholderImage } from "./PlaceholderImage";

export type NewsCardProps = {
  tag: string;
  date: string;
  title: string;
  excerpt: string;
  href?: string;
};

export function NewsCard({ tag, date, title, excerpt, href = "#news" }: NewsCardProps) {
  return (
    <article className="overflow-hidden rounded-lg border border-[#17304d1a] bg-white shadow-[0_16px_38px_rgba(23,48,77,0.07)]">
      <PlaceholderImage label={tag} variant="news" />
      <div className="p-4">
        <div className="mb-3 flex items-center justify-between gap-3 text-[11px] text-[#8b9bb0]">
          <span className=" border border-[#64748b] px-[7px] py-1 uppercase font-[manrope] font-bold tracking-[1.84px]">{tag}</span>
          <time className="font-[Inter] font-base text-[15px]">{date}</time>
        </div>
        <h3 className="m-0 text-heading-7 text-[#071a2b]">{title}</h3>
        <p className="mt-2 mb-3.5 text-body-sm text-gray-captionGray">{excerpt}</p>
        <a className="ds-btn-link font-[raleway] text-[16px]" href={href}>Read More</a>
      </div>
    </article>
  );
}
