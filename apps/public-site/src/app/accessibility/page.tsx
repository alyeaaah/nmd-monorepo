import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, legalLinkClass, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Accessibility | NMDC Feed",
  description: "Our accessibility goals and how to report a barrier.",
  alternates: { canonical: "/accessibility" },
};

const sections: LegalSection[] = [
  {
    id: "commitment",
    title: "Our commitment",
    body: "Our goal is to make this website usable by as many people as possible. We use WCAG as a reference for accessibility improvements; this is not a declaration of conformance. A full accessibility review and approved target are required before launch.",
  },
  {
    id: "what-we-do",
    title: "What we do",
    body: "The current portal includes descriptive page headings, text alternatives where supplied, labelled contact form fields and accessible error feedback, and responsive layouts. Keyboard operation, contrast and assistive-technology support should be verified as content and features are added.",
  },
  {
    id: "known-limitations",
    title: "Known limitations",
    body: "Rich article content, third-party media, authentication and CAPTCHA can present accessibility barriers. Site-wide conformance has not yet been established; testing these flows with assistive technologies and supplying accessible alternatives remain launch review items.",
  },
  {
    id: "feedback",
    title: "Feedback",
    body: (
      <>
        If something on this website is difficult to use, tell us through the{" "}
        <Link href="/contact#contact-form" className={legalLinkClass}>
          contact form
        </Link>{" "}
        and include the page address and a description of the barrier, without sharing sensitive personal information.
      </>
    ),
  },
];

export default function AccessibilityPage() {
  return (
    <LegalPage
      slug="accessibility"
      title="Accessibility"
      intro="Our accessibility goals and how to report a barrier."
      status="Draft — accessibility review required before launch"
      sections={sections}
    />
  );
}
