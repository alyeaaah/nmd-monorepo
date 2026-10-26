import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, legalLinkClass, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Terms of Use | Dexa Nigeria",
  description: "Terms that apply when you use the Dexa in Nigeria website.",
};

const sections: LegalSection[] = [
  {
    id: "about-this-website",
    title: "About this website",
    body: "This website provides corporate and product information about Dexa in Nigeria, part of Dexa Group. By using it you agree to these terms.",
  },
  {
    id: "not-medical-advice",
    title: "Not medical advice",
    body: "Information on this website is for general information only. It does not replace advice from a qualified healthcare professional and is not an emergency channel. In a medical emergency, contact your doctor or local emergency services.",
  },
  {
    id: "hcp-portal",
    title: "HCP portal",
    body: "Professional content in the HCP portal is intended for verified healthcare professionals. Keep your sign-in details confidential and do not share professional content with the public.",
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    body: "Do not misuse the website, for example by attempting to gain unauthorised access, interfering with its operation, or submitting false reports through the safety and contact forms.",
  },
  {
    id: "intellectual-property",
    title: "Intellectual property",
    body: "Content, trademarks and logos on this website belong to Dexa Group or its licensors and may not be reused without permission.",
  },
  {
    id: "changes-and-contact",
    title: "Changes and contact",
    body: (
      <>
        These terms may be updated from time to time. Questions can be sent through the{" "}
        <Link href="/contact" className={legalLinkClass}>
          contact form
        </Link>
        .
      </>
    ),
  },
];

export default function TermsOfUsePage() {
  return (
    <LegalPage
      slug="terms-of-use"
      title="Terms of Use"
      intro="Terms that apply when you use the Dexa in Nigeria website."
      sections={sections}
    />
  );
}
