import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Notice | Dexa Nigeria",
  description:
    "How Dexa in Nigeria handles personal information submitted through this website, including enquiries.",
};

const sections: LegalSection[] = [
  {
    id: "scope",
    title: "Scope",
    body: "This notice explains, in general terms, how personal information submitted through this website (for example, through the contact form) is handled. It applies to this website only and does not describe every processing activity across Dexa Group.",
  },
  {
    id: "what-we-collect",
    title: "What we collect",
    body: "When you use the contact form, you may provide your name, contact details, and information relevant to your enquiry, such as a product name.",
  },
  {
    id: "how-information-is-used",
    title: "How information is used",
    body: "Information you submit is used to review and respond to your enquiry. It is not used for unrelated marketing purposes.",
  },
  {
    id: "retention-and-sharing",
    title: "Retention and sharing",
    body: "Information is retained only as long as needed for the purpose it was collected for, and may be shared within Dexa Group where necessary to respond to your enquiry.",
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
    <LegalPage
      slug="privacy-notice"
      title="Privacy Notice"
      intro="How Dexa in Nigeria handles personal information submitted through this website, including enquiries."
      sections={sections}
    />
  );
}
