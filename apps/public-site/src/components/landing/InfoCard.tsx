import type { ReactNode } from "react";

export type InfoCardProps = {
  title: string;
  body: string;
  icon: ReactNode;
};

export function InfoCard({ title, body, icon }: InfoCardProps) {
  return (
    <article className="min-h-[138px] relative rounded-lg border border-[#17304d1a] bg-white/90 p-5">
      <div className="absolute mb-3 grid h-11 w-11 -top-5 place-items-center rounded-lg bg-brand-100 text-brand-500 text-xl">{icon}</div>
      <h3 className="mt-4 text-heading-7 text-[#15314e]">{title}</h3>
      <p className="mt-2 mb-0 font-sans text-body-md text-gray-captionGray">{body}</p>
    </article>
  );
}
