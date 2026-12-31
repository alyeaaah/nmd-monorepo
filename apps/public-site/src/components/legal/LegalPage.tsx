import type { ReactNode } from "react";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";

export type LegalSection = { id: string; title: string; body: ReactNode };

/**
 * Shared layout for the Legal pages linked from the footer (Privacy Notice,
 * Cookie Notice, Terms and Conditions, Accessibility): hero with an on-page index,
 * then one section per heading.
 */
export function LegalPage({
  slug,
  title,
  intro,
  status = "Draft — requires review before launch",
  eyebrow = "Legal",
  sections,
}: {
  slug: string;
  title: string;
  intro: string;
  status?: string;
  eyebrow?: string;
  sections: LegalSection[];
}) {
  const titleId = `${slug}-title`;
  return (
    <div className="bg-surface-subtle">
      <section aria-labelledby={titleId} className="bg-brand-800 text-gray-whiteText">
        <LayoutWrapper className="grid gap-10 py-12 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-16 md:py-16">
          <div className="min-w-0 self-center">
            <p className="mb-3 mt-0 flex items-center gap-3 text-overline font-medium uppercase tracking-widest text-white/70 before:h-px before:w-7 before:bg-current">
              {eyebrow}
            </p>
            <h1 id={titleId} className="m-0 font-display text-heading-4 md:text-heading-3">
              {title}
            </h1>
            <p className="mb-5 mt-3 max-w-2xl text-body-md text-white/75">{intro}</p>
            <p className="m-0 text-caption uppercase tracking-widest text-white/75">
              Policy status: {status}
            </p>
          </div>
          <nav aria-label="On this page" className="min-w-0 md:pl-8">
            <h2 className="mb-4 mt-0 text-overline font-medium uppercase tracking-widest text-white/75">
              On this page
            </h2>
            <ul className="m-0 grid list-none gap-3 p-0">
              {sections.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="text-body-sm text-white/75 underline-offset-4 hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                  >
                    {section.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </LayoutWrapper>
      </section>
      <LayoutWrapper className="py-12 md:py-16">
        <article aria-label={title} className="grid max-w-3xl gap-8 md:gap-9">
          {sections.map((section) => (
            <section
              id={section.id}
              key={section.id}
              aria-labelledby={`${section.id}-heading`}
              className="scroll-mt-32"
            >
              <h2
                id={`${section.id}-heading`}
                className="mb-2 mt-0 font-semibold text-heading-6 text-navy-900"
              >
                {section.title}
              </h2>
              <div className="flow-root font-normal text-body-md text-slate-600 md:text-body-lg [&_p]:m-0 [&_p+p]:mt-4">
                {section.body}
              </div>
            </section>
          ))}
        </article>
      </LayoutWrapper>
      <SiteFooter />
    </div>
  );
}

const linkClass =
  "text-inherit underline decoration-navy-200 underline-offset-4 hover:decoration-navy-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-navy-500";
export const legalLinkClass = linkClass;
