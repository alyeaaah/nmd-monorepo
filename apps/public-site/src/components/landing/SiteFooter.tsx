"use client";

import type { SiteFooterProps } from "@repo/ui/site-footer";
import { BrandMark } from "@/components/BrandMark";
import { useCatalogVisibility, useReaderRubrics } from "@/app/providers";

export function SiteFooter(props: SiteFooterProps) {
  const rubrics = useReaderRubrics();
  const showProducts = useCatalogVisibility() && (props.showProducts ?? true);
  const columns = [
    {
      title: "Jelajahi",
      links: [
        ["Beranda", "/"],
        ["Semua berita", "/news"],
        ...rubrics.map((r) => [r.name, `/section/${r.slug}`]),
        ...(showProducts ? [["Produk", "/products"]] : []),
      ],
    },
    {
      title: "NMDC",
      links: [
        ["Tentang kami", "/about"],
        ["Standar editorial", "/about/editorial"],
        ["Kontak", "/contact"],
        ["Masuk", "/auth/login"],
      ],
    },
    {
      title: "Informasi",
      links: [
        ["Privasi", props.privacyNoticeHref ?? "/privacy-notice"],
        ["Cookie", "/cookie-notice"],
        ["Ketentuan", "/terms-of-use"],
        ["Aksesibilitas", "/accessibility"],
      ],
    },
  ];
  const root = (props.baseUrl ?? "").replace(/\/$/, "");
  return (
    <footer
      className={`relative overflow-hidden bg-reader-footer text-white dark:border-t-2 dark:border-neutral-600 ${props.className ?? ""}`}
    >
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full text-reader-accent opacity-10"
        viewBox="0 0 1200 400"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <pattern
            id="reader-footer-pattern"
            width="180"
            height="100"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M-20 80 70 -10 180 100 M50 120 150 20 210 80"
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="1200" height="400" fill="url(#reader-footer-pattern)" />
      </svg>
      <div className="relative mx-auto grid max-w-screen-xl gap-10 px-5 py-12 sm:px-8 lg:grid-cols-[1fr_2fr] lg:px-10">
        <div>
          <a href={`${root}/`} aria-label="Beranda NMDC Feed">
            <BrandMark inverse />
          </a>
          <p className="mt-5 max-w-xs text-body-sm text-white/80">
            Temukan berita dan cerita terbaru dari NMDC Feed.
          </p>
        </div>
        <div className="grid gap-7 sm:grid-cols-3">
          {columns.map((column) => (
            <section key={column.title}>
              <h3 className="font-display text-heading-7 font-bold">
                {column.title}
              </h3>
              <div
                aria-hidden="true"
                className="my-3 h-1 w-7 rounded-full bg-brand-400"
              />
              <ul className="m-0 list-none space-y-1 p-0">
                {column.links.map(([name, href]) => (
                  <li key={href}>
                    <a
                      href={href.startsWith("/") ? `${root}${href}` : href}
                      className="inline-flex min-h-7 items-center text-body-sm text-white/85 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-400"
                    >
                      {name}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <p className="col-span-full border-t border-white/20 pt-6 text-caption text-white/75">
          © {new Date().getFullYear()} NMDC Feed.
        </p>
      </div>
    </footer>
  );
}
