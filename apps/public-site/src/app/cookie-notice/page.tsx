import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, legalLinkClass, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Cookie Notice | NMDC Feed",
  description: "Which cookies this website uses and why.",
};

const sections: LegalSection[] = [
  {
    id: "what-are-cookies",
    title: "What cookies are",
    body: "Cookies are small text files a website stores in your browser. They let the site remember information between pages, such as whether you are signed in.",
  },
  {
    id: "cookies-we-use",
    title: "Cookies this website uses",
    body: "Strictly necessary cookies keep you signed in to the NMDC Feed portal (a secure session cookie that scripts cannot read, and a companion cookie that only records that a session exists). Security services set their own cookies: Google reCAPTCHA protects the contact and safety forms from abuse, and Google Sign-In is used when you choose to continue with Google.",
  },
  {
    id: "analytics-and-advertising",
    title: "Analytics and advertising",
    body: "This website does not use advertising cookies. If analytics are introduced, this notice will be updated before they are enabled.",
  },
  {
    id: "managing-cookies",
    title: "Managing cookies",
    body: "You can block or delete cookies in your browser settings. Blocking strictly necessary cookies will prevent signing in to the NMDC Feed portal, and blocking reCAPTCHA will prevent the forms from being submitted.",
  },
  {
    id: "more-information",
    title: "More information",
    body: (
      <>
        For how personal information is handled, see the{" "}
        <Link href="/privacy-notice" className={legalLinkClass}>
          Privacy Notice
        </Link>
        .
      </>
    ),
  },
];

export default function CookieNoticePage() {
  return (
    <LegalPage
      slug="cookie-notice"
      title="Cookie Notice"
      intro="Which cookies this website uses and why."
      sections={sections}
    />
  );
}
