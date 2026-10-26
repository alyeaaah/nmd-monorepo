import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, legalLinkClass, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Accessibility | Dexa Nigeria",
  description: "Our commitment to making this website usable for everyone.",
};

const sections: LegalSection[] = [
  {
    id: "commitment",
    title: "Our commitment",
    body: "We aim for this website to be usable by as many people as possible, and we work towards the Web Content Accessibility Guidelines (WCAG) 2.1 level AA.",
  },
  {
    id: "what-we-do",
    title: "What we do",
    body: "Pages use descriptive headings and page titles, images carry text alternatives, form fields have labels and readable error messages, and the site can be used with a keyboard and on small screens.",
  },
  {
    id: "known-limitations",
    title: "Known limitations",
    body: "Some documents and media provided by third parties may not yet be fully accessible. We review and improve content as it is updated.",
  },
  {
    id: "feedback",
    title: "Feedback",
    body: (
      <>
        If something on this website is difficult to use, tell us through the{" "}
        <Link href="/contact" className={legalLinkClass}>
          contact form
        </Link>{" "}
        and include the page address so we can fix it.
      </>
    ),
  },
];

export default function AccessibilityPage() {
  return (
    <LegalPage
      slug="accessibility"
      title="Accessibility"
      intro="Our commitment to making this website usable for everyone."
      sections={sections}
    />
  );
}
