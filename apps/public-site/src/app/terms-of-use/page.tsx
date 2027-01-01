import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, legalLinkClass, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Terms and Conditions | NMDC Feed",
  description: "Draft terms for accessing and using NMDC Feed.",
  alternates: { canonical: "/terms-of-use" },
};

const sections: LegalSection[] = [
  { id: "scope", title: "Scope and status", body: "These are draft terms describing the portal. The operator, governing law and applicable rights and obligations require review and approval before the terms are published as binding conditions." },
  { id: "content", title: "Content and information", body: <>Information is intended for general reading and does not replace professional medical advice. Refer to the proposed <Link href="/about/editorial" className={legalLinkClass}>Editorial Standards</Link> for accuracy, sourcing and corrections. The operator must confirm rights and any reuse or attribution terms before launch.</> },
  { id: "access", title: "Account access and use", body: "Keep account credentials secure and do not misuse the portal, impersonate others or submit malicious or unsolicited content. Staff functions require the appropriate permissions; public registration is not staff authorization. The final account terms and enforcement process are subject to operator approval." },
  { id: "privacy", title: "Privacy and cookies", body: <>Read the draft <Link href="/privacy-notice" className={legalLinkClass}>Privacy Notice</Link> and <Link href="/cookie-notice" className={legalLinkClass}>Cookie Notice</Link> for information about portal data and session technologies.</> },
  { id: "contact", title: "Questions and feedback", body: <>Use the <Link href="/contact#contact-form" className={legalLinkClass}>contact form</Link> for general questions, or <Link href="/contact?topic=correction#contact-form" className={legalLinkClass}>suggest a correction</Link> about a published article.</> },
];

export default function TermsPage() {
  return <LegalPage slug="terms-of-use" title="Terms and Conditions" intro="Draft terms for accessing and using NMDC Feed." sections={sections} />;
}
