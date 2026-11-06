import {
  FacebookOutlined,
  InstagramOutlined,
  LinkedinOutlined,
  YoutubeOutlined,
} from "@ant-design/icons";
import { AskDexaWidget, type AskDexaWidgetProps } from "./AskDexaWidget";

export type SiteFooterProps = {
  className?: string;
  /** Public-site origin for footer links when rendered outside the public site. */
  baseUrl?: string;
  privacyNoticeHref?: string;
  showAskDexaButton?: boolean;
  askDexaIconSrc?: string;
  /** Brand logo above the tagline, shown white on the footer background. */
  logoSrc?: string;
  faqUrl?: string;
  /** Shown in the Ask Dexa panel; pass it only to users who may open Dexan AI. */
  dexanAiLink?: AskDexaWidgetProps["dexanAiLink"];
};

type FooterLink = { label: string; href: string | null };

// href null: the page is not published yet (legal copy pending), so the label
// renders as text instead of a link that goes nowhere.
const footerColumns: { title: string; links: FooterLink[] }[] = [
  {
    title: "About",
    links: [
      { label: "Dexa in Nigeria", href: "/about/dexa-nigeria" },
      { label: "Dexa International", href: "/about/dexa-international" },
      { label: "Products", href: "/products" },
      { label: "Science & Quality", href: "/science-quality" },
    ],
  },
  {
    title: "Engage",
    links: [
      { label: "Our Impact", href: "/our-impact" },
      { label: "News & Insights", href: "/news" },
      { label: "HCP Access", href: "/hcp-access" },
      { label: "Contact", href: "/contact" },
    ],
  },
  {
    title: "Safety",
    links: [
      { label: "Safety overview", href: "/#safety" },
      { label: "Report a side effect", href: "/safety/side-effect" },
      { label: "Product quality issue", href: "/safety/quality-issue" },
      { label: "Medical information", href: "/safety/medical-information" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy Notice", href: "/privacy-notice" },
      { label: "Cookie Notice", href: "/cookie-notice" },
      { label: "Terms and Conditions", href: "/terms-of-use" },
      { label: "Accessibility", href: "/accessibility" },
    ],
  },
];

const contactItems = [
  ["Email", "Get in touch"],
  ["General information", "info@dexagroup.com"],
  ["Government and media relations", "corporate.communications@dexagroup.com"],
  ["HR and recruitment", "recruitment.corporate@dexagroup.com"],
  ["International partnership", "partnership@dexagroup.com"],
];

export function SiteFooter({
  className = "",
  baseUrl = "",
  privacyNoticeHref = "/privacy-notice",
  showAskDexaButton = true,
  askDexaIconSrc = "/assets/icons/chat.svg",
  logoSrc,
  faqUrl,
  dexanAiLink,
}: SiteFooterProps) {
  return (
    <footer className={`relative bg-[#811814] text-white/70 ${className}`}>
      <div className="mx-auto grid w-full max-w-[1240px] grid-cols-[minmax(260px,0.78fr)_minmax(0,1.22fr)] gap-[90px] px-5 py-[78px] pb-14 sm:px-8 lg:px-10 max-[1080px]:grid-cols-1">
        <div className="min-w-0">
          {logoSrc ? (
            <a href={`${baseUrl}/`} aria-label="Dexa Nigeria home" className="inline-flex">
              <img src={logoSrc} alt="Dexa logo" className="h-16 w-auto brightness-0 invert" />
            </a>
          ) : null}
          <p className="mt-5 max-w-[300px] font-[inter]">
            Dexa in Nigeria delivers quality-assured medicines, backed by Dexa
            Group&apos;s expertise.
          </p>
          <div className="mt-9 grid gap-3.5">
            {contactItems.map(([label, value], index) => (
              <div key={`${label}-${value}`}>
                <span className="text-[12px] font-[poppins] font-medium uppercase tracking-[0.4px] text-white/45">
                  {label}
                </span>
                {index !== 0 ? (
                  <a
                    className="mt-1 block text-body-md text-gray-whiteText no-underline break-all"
                    href={`mailto:${value}`}
                  >
                    {value}
                  </a>
                ) : (
                  <strong className="mt-1 block text-heading-6 font-[raleway] font-semibold text-gray-whiteText no-underline">
                    {value}
                  </strong>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-9 max-[1080px]:mt-11 max-[1080px]:grid-cols-2 max-[720px]:grid-cols-1 max-[720px]:gap-6">
          {footerColumns.map((column) => (
            <div key={column.title}>
              <h3 className="text-[13px] font-[manrope] font-semibold uppercase tracking-[1.56px] text-white/45">
                {column.title}
              </h3>
              {column.links.map((link) => {
                const href =
                  link.label === "Privacy Notice" ? privacyNoticeHref : link.href;
                return href ? (
                  <a
                    className="mt-3 block text-sm font-[inter] text-white/80"
                    href={href.startsWith("/") ? `${baseUrl}${href}` : href}
                    key={link.label}
                  >
                    {link.label}
                  </a>
                ) : (
                  <span
                    className="mt-3 block text-sm font-[inter] text-white/45"
                    key={link.label}
                  >
                    {link.label}
                  </span>
                );
              })}
            </div>
          ))}

          <div className="mt-10">
            <h3 className="text-[12px] font-[poppins] font-[500] uppercase text-white/45">
              Connect with us
            </h3>
            <strong className="mt-1 block text-heading-6 font-[raleway] font-semibold text-white">
              Stay connected
            </strong>
            <p className="mt-3 text-[16px] font-base text-white/50">
              Stay connected with us and be part of our mission to promote
              health.
            </p>
            <div className="mt-5 flex gap-3.5" aria-label="Social links">
              <span
                aria-label="LinkedIn"
                className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white"
              >
                <LinkedinOutlined />
              </span>
              <span
                aria-label="Instagram"
                className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white"
              >
                <InstagramOutlined />
              </span>
              <span
                aria-label="Facebook"
                className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white"
              >
                <FacebookOutlined />
              </span>
              <span
                aria-label="YouTube"
                className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white"
              >
                <YoutubeOutlined />
              </span>
            </div>
          </div>

          <div className="mt-10">
            <h3 className="text-[12px] font-[poppins] font-[500] uppercase text-white/45">
              Phone
            </h3>
            <strong className="mt-1 block text-heading-6 font-[raleway] font-semibold text-white">
              Call us
            </strong>
            <p className="mt-3 text-[16px] font-base text-white/90">
              +62 21 7454-111
            </p>
          </div>
        </div>

        <div className="col-span-full mt-[76px] grid grid-cols-2 gap-12 border-t border-white/10 pt-7 max-[720px]:grid-cols-1">
          <span className="text-[13px] font-[inter] text-white/55">
            © 2026 Dexa. Part of Dexa Group, an Indonesian pharmaceutical
            group.
          </span>
          <span className="text-[13px] font-[inter] text-white/55">
            Corporate information only. This website does not provide medical
            advice and is not an emergency channel.
          </span>
        </div>
      </div>
      {showAskDexaButton ? (
        <AskDexaWidget
          iconSrc={askDexaIconSrc}
          faqUrl={faqUrl}
          baseUrl={baseUrl}
          dexanAiLink={dexanAiLink}
        />
      ) : null}
    </footer>
  );
}
