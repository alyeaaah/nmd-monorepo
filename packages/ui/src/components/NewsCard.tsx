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
        <div className="mb-3 flex items-center justify-between gap-3 text-[11px] font-extrabold text-[#8b9bb0]">
          <span className="rounded border border-[#17304d21] px-[7px] py-1 uppercase">{tag}</span>
          <time>{date}</time>
        </div>
        <h3 className="m-0 text-[15px] font-black leading-tight text-[#15314e]">{title}</h3>
        <p className="mt-2 mb-3.5 min-h-[58px] text-xs font-semibold leading-normal text-[#617186]">{excerpt}</p>
        <a className="ds-btn-link" href={href}>Read More</a>
      </div>
    </article>
  );
}
