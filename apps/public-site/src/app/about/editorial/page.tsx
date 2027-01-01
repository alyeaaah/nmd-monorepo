import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, legalLinkClass, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Editorial standards | NMDC Feed",
  description: "Our proposed standards for sourcing, editorial review, corrections and sponsorship.",
  alternates: { canonical: "/about/editorial" },
};

const sections: LegalSection[] = [
  {
    id: "purpose",
    title: "Purpose and responsibility",
    body: <>NMDC Feed is a news and information portal. Our proposed editorial standards aim to make news understandable, distinguish reported facts from opinions and provide context. Read more <Link href="/about" className={legalLinkClass}>about NMDC Feed</Link>.</>,
  },
  {
    id: "sourcing",
    title: "Sourcing and accuracy",
    body: "The proposed sourcing standard is to check important claims against reliable evidence, prefer primary sources when available, attribute other people's reporting, and distinguish verified information from uncertainty. Editors should avoid misleading headlines and images, and explain material limitations or disputed claims.",
  },
  {
    id: "review",
    title: "Editorial review and publication",
    body: "Drafts and working revisions remain private. A public story uses an approved revision; a new revision must be reviewed before it replaces the published version. The proposed newsroom policy requires human editorial approval, including any future AI-assisted reporting, with clear AI attribution where applicable.",
  },
  {
    id: "corrections",
    title: "Corrections and updates",
    body: <>
      <p>Readers can use the Suggest a correction link on a published story to open a contact form with the article address already filled in, or <Link href="/contact?topic=correction#contact-form" className={legalLinkClass}>submit a correction directly</Link>. Explain what appears incorrect and include a source or context if available.</p>
      <p>The proposed policy is to review correction requests, verify the facts and clearly explain material corrections. A submitted request is stored for review; it does not automatically amend an article or guarantee a response time.</p>
    </>,
  },
  {
    id: "sponsorship",
    title: "Sponsorship and independence",
    body: "The proposed standard is that editorial decisions should not be determined by advertisers or sponsors. Paid, sponsored or affiliate content should be clearly identified for readers, and potential conflicts disclosed. The disclosure workflow and labels are subject to newsroom approval before sponsored publishing begins.",
  },
  {
    id: "responsible-information",
    title: "Responsible information",
    body: <>Content is intended for general reading, not personal medical advice. Consult a qualified professional for personal healthcare decisions. See the <Link href="/terms-of-use" className={legalLinkClass}>Terms and Conditions</Link> for draft portal-use guidance.</>,
  },
  {
    id: "feedback",
    title: "Reach the newsroom",
    body: <>Use the <Link href="/contact#contact-form" className={legalLinkClass}>Contact the team</Link> form for news tips, corrections, partnerships or feedback. Avoid sharing confidential or sensitive personal information in general messages. See the <Link href="/privacy-notice" className={legalLinkClass}>Privacy Notice</Link> for information about submitted data. The newsroom recipient and delivery process require launch sign-off.</>,
  },
];

export default function EditorialPage() {
  return <LegalPage slug="editorial" title="Editorial standards" eyebrow="Editorial"
    intro="Proposed newsroom standards for sourcing, editorial review, corrections and sponsorship."
    status="Draft — requires editorial approval before launch" sections={sections} />;
}
