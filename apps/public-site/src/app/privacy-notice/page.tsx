import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, legalLinkClass, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Notice | NMDC Feed",
  description: "Draft information about how NMDC Feed handles information submitted through the portal.",
  alternates: { canonical: "/privacy-notice" },
};

const sections: LegalSection[] = [
  { id: "scope", title: "Scope and operator", body: "This draft describes the data handled by the portal. The legal operator, responsible privacy contact, applicable privacy requirements and approved notice must be confirmed before launch." },
  { id: "collection", title: "Information submitted", body: <>
    <p>The contact form collects your name, email address, chosen topic and message, with optional organization and public article URL. Submissions are stored so the team can review reader feedback and corrections.</p>
    <p>Account registration and sign-in use name and email, credentials or the linked Google identity, and any profile details you provide. Retired professional verification records may contain phone number, professional title, specialties, licence number, institution, country and address, plus verification status and consent choices. The old professional registration form is no longer available. Provide only the information needed by the relevant form.</p>
  </> },
  { id: "use", title: "How information is used", body: "The portal stores account information to support sign-in, verification, account security and authorized access. Contact submissions support reader requests. Do not include passwords, patient records or other sensitive information in the general contact form. A submitted message is not an emergency or medical-advice channel." },
  { id: "services", title: "Service providers and security", body: <>The application uses session cookies and abuse protection; see the <Link href="/cookie-notice" className={legalLinkClass}>Cookie Notice</Link>. When enabled, Google sign-in and reCAPTCHA use Google services. Published media may be served from configured media storage. Loading an optional video player contacts YouTube, which may process connection information under its own terms; readers can use the transcript without loading the player. The actual hosting, messaging, media and security service providers, regional transfers and their data handling must be reviewed before launch.</> },
  { id: "retention", title: "Retention and data requests", body: "The retention schedules, deletion procedures, authorized access and process for requests about personal information are not yet confirmed. These must be approved with the actual portal operator before the final notice is published." },
  { id: "contact", title: "Privacy questions", body: <>Use the <Link href="/contact#contact-form" className={legalLinkClass}>contact form</Link> for general questions about the portal. Do not send sensitive personal data in the message. The dedicated privacy contact and formal request process still need approval; the general form is not represented as a verified privacy-rights channel.</> },
];

export default function NoticePage() {
  return <LegalPage slug="privacy-notice" title="Privacy Notice" intro="Draft information about data submitted through NMDC Feed." sections={sections} />;
}
