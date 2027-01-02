import type { ReactNode } from "react";

export type SiteFooterProps = {
  className?: string;
  baseUrl?: string;
  privacyNoticeHref?: string;
  logoSrc?: string;
  logo?: ReactNode;
  showProducts?: boolean;
};

const columns = (showProducts: boolean) => [
  { title: "Discover", links: [["Home", "/"], ["News & Insights", "/news"], ...(showProducts ? [["Products", "/products"]] : [])] },
  { title: "About", links: [["About NMDC Feed", "/about"], ["Editorial Standards", "/about/editorial"], ["Contact", "/contact"], ["Staff sign in", "/auth/login"]] },
  { title: "Legal", links: [["Privacy Notice", "/privacy-notice"], ["Cookie Notice", "/cookie-notice"], ["Terms and Conditions", "/terms-of-use"], ["Accessibility", "/accessibility"]] },
];

export function SiteFooter({ className = "", baseUrl = "", privacyNoticeHref = "/privacy-notice", logoSrc, logo, showProducts = true }: SiteFooterProps) {
  const root = baseUrl.replace(/\/$/, "");
  return (
    <footer role="contentinfo" className={`bg-[#061f35] text-white/70 ${className}`}>
      <h2 className="sr-only">Site information</h2>
      <div className="mx-auto grid w-full max-w-[1240px] gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_2fr] lg:px-10">
        <div>
          <a href={`${root}/`} aria-label="NMDC Feed home" className="inline-flex">{logo ?? (logoSrc ? <img src={logoSrc} alt="NMDC Feed logo" className="h-12 w-auto rounded bg-white px-2" /> : <strong className="text-white">NMDC Feed</strong>)}</a>
          <p className="mt-5 max-w-[300px]">Discover published news, information, and insights.</p>
          <a className="font-semibold text-white" href={`${root}/contact`}>Get in touch</a>
        </div>
        <div className="grid gap-8 sm:grid-cols-3">
          {columns(showProducts).map((column) => <div key={column.title}>
            <h3 className="text-caption font-semibold uppercase tracking-wider text-white/60">{column.title}</h3>
            {column.links.map(([label, href]) => {
              const path = label === "Privacy Notice" ? privacyNoticeHref : href;
              return <a className="mt-3 block text-sm text-white/85" href={path.startsWith("/") ? `${root}${path}` : path} key={label}>{label}</a>;
            })}
          </div>)}
        </div>
        <div className="col-span-full flex flex-wrap justify-between gap-4 border-t border-white/15 pt-6 text-caption">
          <span>© {new Date().getFullYear()} NMDC Feed.</span>
          <span>Information only. Not a substitute for medical advice or an emergency channel.</span>
        </div>
      </div>
    </footer>
  );
}
