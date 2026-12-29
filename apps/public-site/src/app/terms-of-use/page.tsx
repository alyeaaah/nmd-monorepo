import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Terms and Conditions | NMDC Feed",
  description: "Draft terms for accessing and using NMDC Feed.",
};

const sections: LegalSection[] = [
  {
    "id": "scope",
    "title": "Scope",
    "body": "This draft describes the portal and will need review and approval by its operator before it is published as binding terms."
  },
  {
    "id": "content",
    "title": "Content and information",
    "body": "Information is provided for general reading. It does not replace professional medical advice. Content rights remain with their respective owners."
  },
  {
    "id": "access",
    "title": "Account access",
    "body": "Keep your account credentials secure and use the portal responsibly."
  },
  {
    "id": "contact",
    "title": "Questions and feedback",
    "body": "Use the contact form to ask about the portal or report a concern."
  }
];

export default function NoticePage() {
  return <LegalPage slug="terms-of-use" title="Terms and Conditions" intro="Draft terms for accessing and using NMDC Feed." status="Draft — requires review before launch" sections={sections} />;
}
