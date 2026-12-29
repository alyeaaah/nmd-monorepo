import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Notice | NMDC Feed",
  description: "Draft information about personal data submitted through NMDC Feed.",
};

const sections: LegalSection[] = [
  {
    "id": "scope",
    "title": "Scope",
    "body": "This draft covers information submitted through the portal, including account and contact forms. The final notice must identify the operator and applicable privacy terms."
  },
  {
    "id": "collection",
    "title": "Information submitted",
    "body": "Account registration, professional verification, and contact forms may request information relevant to those tasks."
  },
  {
    "id": "contact",
    "title": "Privacy questions",
    "body": "Use the contact form for questions about this portal. Confirm the appropriate privacy contact and retention policy before publication."
  }
];

export default function NoticePage() {
  return <LegalPage slug="privacy-notice" title="Privacy Notice" intro="Draft information about personal data submitted through NMDC Feed." status="Draft — requires review before launch" sections={sections} />;
}
