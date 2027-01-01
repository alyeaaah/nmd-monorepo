import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, legalLinkClass, type LegalSection } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Cookie Notice | NMDC Feed",
  description: "Draft information about session cookies, security services and tracking on NMDC Feed.",
  alternates: { canonical: "/cookie-notice" },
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
    body: "The portal uses a session cookie that scripts cannot read (HttpOnly), and a companion sign-in indicator that does not contain the session token. Both use SameSite=Lax and Secure in production. Their lifetime follows the session; the deployment determines the cookie domain. When enabled, Google reCAPTCHA protects the contact form from abuse. Google Identity Services is loaded on the sign-in page.",
  },
  {
    id: "analytics-and-advertising",
    title: "Analytics and advertising",
    body: "The discovery measurement adapter is disabled in deployed builds; only explicitly opted-in synthetic local tests can record its allowlisted events. No live analytics destination or advertising trackers are configured by this change. That does not establish the production configuration or what third-party services may store. Hosting, Google services, externally loaded fonts and any future analytics or advertising must be reviewed before launch; update this notice and any required preferences before enabling new tracking.",
  },
  {
    id: "optional-video",
    title: "Optional embedded video",
    body: "Video stories show a poster and readable transcript before loading a player. Choosing to load a video contacts YouTube in privacy-enhanced mode; the provider may process your connection information and use cookies or other storage. You may choose not to load it, close the player, and continue reading the transcript and article. The site does not save your video-loading choice as consent for future videos. Review third-party video behavior and any applicable notice or preference requirements before public launch.",
  },
  {
    id: "managing-cookies",
    title: "Managing cookies",
    body: "You can block or delete cookies in your browser settings. Blocking session cookies can prevent sign-in. If CAPTCHA is enabled, blocking reCAPTCHA can prevent contact submission. Browser settings may also restrict third-party cookies; service-specific effects need verification in the deployed site.",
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
      intro="Draft information about session cookies, security services and tracking."
      sections={sections}
    />
  );
}
