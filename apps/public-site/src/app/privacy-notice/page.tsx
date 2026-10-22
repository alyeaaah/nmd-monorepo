import type { Metadata } from "next";
import Link from "next/link";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";

export const metadata: Metadata = {
  title: "Privacy Notice | Dexa Nigeria",
  description:
    "How Dexa in Nigeria handles personal information submitted through this website, including safety reports and enquiries.",
};

const sections = [
  {
    id: "scope",
    title: "Scope",
    body: "This notice explains, in general terms, how personal information submitted through this website (for example, through the contact or safety forms) is handled. It applies to this website only and does not describe every processing activity across Dexa Group.",
  },
  {
    id: "what-we-collect",
    title: "What we collect",
    body: "When you use the contact or safety forms, you may provide your name, contact details, and information relevant to your enquiry or report, such as a product name or a description of a suspected side effect or product quality issue.",
  },
  {
    id: "how-information-is-used",
    title: "How information is used",
    body: "Information you submit is used to review and respond to your enquiry, and, where relevant, to assess it within Dexa Group's product safety and quality processes. It is not used for unrelated marketing purposes.",
  },
  {
    id: "retention-and-sharing",
    title: "Retention and sharing",
    body: "Information is retained only as long as needed for the purpose it was collected for, and may be shared within Dexa Group where necessary to review a safety report or complaint.",
  },
  {
    id: "your-rights-and-contact",
    title: "Your rights and contact",
    body: (
      <>
        You may ask about the information you have submitted through this
        website by using the{" "}
        <Link
          href="/contact"
          className="text-inherit underline decoration-navy-200 underline-offset-4 hover:decoration-navy-500"
        >
          contact form
        </Link>
        . Nigeria-specific contact details for privacy enquiries will be
        published on this page once confirmed.
      </>
    ),
  },
];

export default function PrivacyNoticePage() {
  return (
    <div className="bg-surface-subtle">
      <section
        aria-labelledby="privacy-notice-title"
        className="bg-brand-800 text-gray-whiteText"
      >
        <LayoutWrapper className="grid gap-10 py-12 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-16 md:py-16">
          <div className="min-w-0 self-center">
            <p className="mb-3 mt-0 flex items-center gap-3 text-overline font-medium uppercase tracking-widest text-white/70 before:h-px before:w-7 before:bg-current">
              Legal
            </p>
            <h1
              id="privacy-notice-title"
              className="m-0 font-display text-heading-4 md:text-heading-3"
            >
              Privacy Notice
            </h1>
            <p className="mb-5 mt-3 max-w-2xl text-body-md text-white/75">
              How Dexa in Nigeria handles personal information submitted through
              this website, including safety reports and enquiries.
            </p>
            <p className="m-0 text-caption uppercase tracking-widest text-white/50">
              Last reviewed: General information — Under review
            </p>
          </div>
          <nav aria-label="On this page" className="min-w-0 md:pl-8">
            <h2 className="mb-4 mt-0 text-overline font-medium uppercase tracking-widest text-white/50">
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
        <article
          aria-label="Privacy notice"
          className="grid max-w-3xl gap-8 md:gap-9"
        >
          {sections.map((section) => (
            <section
              id={section.id}
              key={section.id}
              aria-labelledby={`${section.id}-heading`}
              className="scroll-mt-32"
            >
              <h2
                id={`${section.id}-heading`}
                className="mb-2 mt-0 font-display text-heading-6 text-navy-900"
              >
                {section.title}
              </h2>
              <p className="m-0 text-body-md text-slate-600 md:text-body-lg">
                {section.body}
              </p>
            </section>
          ))}
        </article>
      </LayoutWrapper>
      <SiteFooter />
    </div>
  );
}
