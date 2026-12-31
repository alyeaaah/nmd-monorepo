import type { Metadata } from "next";
import {
  ArrowRightOutlined,
  BankOutlined,
  SafetyCertificateOutlined
} from "@ant-design/icons";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { normalizeContactArticleUrl } from "@repo/shared-schema";
import { clientEnv } from "@/config/env";
import { ContactForm } from "./_components/ContactForm";

export const metadata: Metadata = {
  title: "Contact | NMDC Feed",
  description: "Contact NMDC Feed for editorial, general, and professional access enquiries."
};

const contactChannels = [
  {
    title: "General Or Business Enquiry",
    body: "Editorial feedback, corrections, partnerships, or general questions.",
    icon: <BankOutlined />,
    links: [{ label: "Send us a message", href: "#contact-form" }]
  },
  {
    title: "Healthcare Professional Access",
    body: "Prescribing and product information restricted to healthcare professionals.",
    icon: <SafetyCertificateOutlined />,
    links: [{ label: "Go to NMD Access", href: "/nmd-access" }]
  }
];

// Typography tokens mirrored from the Our Impact page for a consistent look.
const kicker = "m-0 mb-3 inline-flex items-center text-body-xs font-medium uppercase tracking-normal text-white before:block before:h-px before:w-8 before:bg-white/80 before:mr-2";
const h1 = "text-heading-2 font-bold text-white";
const h2 = "text-heading-3 font-semibold text-brand-500";
const paragraph = "text-body-md text-gray-darkCharcoal";

export default function ContactPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const correction = searchParams.topic === "correction";
  const articleUrl = correction && typeof searchParams.articleUrl === "string"
    ? normalizeContactArticleUrl(searchParams.articleUrl, clientEnv.PUBLIC_URL)
    : null;
  return (
    <div className="overflow-hidden bg-[#f4f8fb]">
      <section data-motion="left" className="bg-[#061f35] text-white">
        <LayoutWrapper className="py-[92px] pb-[82px] max-md:py-16">
          <p className={`${kicker} text-white/80`}>Contact</p>
          <h1 className={h1}>
            Get in touch with NMDC Feed.
          </h1>
          <p className={`${paragraph} text-white/75 mt-4`}>
            Choose the channel that fits your enquiry. NMD access is handled on its
            own dedicated page; everything else can be sent through the form below.
          </p>

          <div className="mt-12 grid grid-cols-2 gap-[38px] border-y border-white/10 py-[26px] pb-[34px] max-md:grid-cols-1">
            {contactChannels.map((channel) => (
              <article className="grid grid-cols-[28px_minmax(0,1fr)] gap-[18px]" key={channel.title}>
                <div className="pt-0.5 text-xl text-white/90">{channel.icon}</div>
                <div>
                  <h3 className="my-2 text-heading-7 font-[raleway] text-white">{channel.title}</h3>
                  <p className={"text-body-sm text-white/60"}>{channel.body}</p>
                  {/* Each card leads to its channel (TC-WEB-CON-04). */}
                  <ul className="m-0 mt-3 grid list-none gap-1.5 p-0">
                    {channel.links.map((link) => (
                      <li key={link.href}>
                        <a
                          className="inline-flex items-center gap-1.5 text-body-sm font-semibold text-white underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                          href={link.href}
                        >
                          {link.label} <ArrowRightOutlined aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </LayoutWrapper>
      </section>

      <section id="contact-form" data-motion="up" className="scroll-mt-24 bg-[#f4f8fb]">
        <LayoutWrapper className="grid min-h-[760px] place-items-center py-[108px] max-md:min-h-0 max-md:py-[60px]">
          <div className="grid w-[min(100%,600px)] gap-8">
            <div>
              <h2 className={h2}>Send us a message</h2>
              <p className={`${paragraph} mt-[22px]`}>
                For general and business enquiries. For professional access, please
                use the NMD Access page.
              </p>
            </div>
            <ContactForm initialTopic={correction ? "correction" : undefined} initialArticleUrl={articleUrl} />
          </div>
        </LayoutWrapper>
      </section>

      <SiteFooter />
    </div>
  );
}
