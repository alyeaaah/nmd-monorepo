import type { ReactNode } from "react";

export type InfoCardProps = {
  title: string;
  body: string;
  icon: ReactNode;
};

export function InfoCard({ title, body, icon }: InfoCardProps) {
  return (
    <article className="min-h-[138px] rounded-lg border border-[#17304d1a] bg-white/90 p-5 shadow-[0_16px_36px_rgba(23,48,77,0.06)]">
      <div className="mb-3 grid h-[30px] w-[30px] place-items-center rounded-lg bg-[#fde9e8] text-[#c8322b]">{icon}</div>
      <h3 className="m-0 text-[15px] font-black leading-tight text-[#15314e]">{title}</h3>
      <p className="mt-2 mb-0 text-xs font-semibold leading-normal text-[#617186]">{body}</p>
    </article>
  );
}
