import type { Metadata } from "next";
import {
  BankOutlined,
  ExperimentOutlined,
  SafetyCertificateOutlined,
  WarningOutlined
} from "@ant-design/icons";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { ContactForm } from "./_components/ContactForm";

export const metadata: Metadata = {
  title: "Contact | Dexa Nigeria",
  description: "Contact Dexa in Nigeria for business enquiries, safety reports, medical information, and HCP access."
};

const contactChannels = [
  {
    title: "General Or Business Enquiry",
    body: "Partnerships, distribution, or other business and commercial questions.",
    icon: <BankOutlined />
  },
  {
    title: "Report A Side Effect Or Product Complaint",
    body: "Suspected adverse reactions and product quality concerns are handled on dedicated safety forms.",
    icon: <WarningOutlined />
  },
  {
    title: "Medical Information",
    body: "Referenced product information for patients, caregivers, and healthcare professionals.",
    icon: <ExperimentOutlined />
  },
  {
    title: "Healthcare Professional Access",
    body: "Prescribing and product information restricted to healthcare professionals.",
    icon: <SafetyCertificateOutlined />
  }
];

// Typography tokens mirrored from the Our Impact page for a consistent look.
const kicker = "m-0 mb-3 inline-flex items-center text-body-xs font-medium uppercase tracking-normal text-white before:block before:h-px before:w-8 before:bg-white/80 before:mr-2";
const h1 = "text-heading-2 font-bold text-white";
const h2 = "text-heading-3 font-semibold text-brand-500";
const paragraph = "text-body-md text-gray-darkCharcoal";

export default function ContactPage() {
  return (
    <div className="overflow-hidden bg-[#f4f8fb]">
      <section data-motion="left" className="bg-[#061f35] text-white">
        <LayoutWrapper className="py-[92px] pb-[82px] max-[720px]:py-16">
          <p className={`${kicker} text-white/80`}>Contact</p>
          <h1 className={h1}>
            Get in touch with Dexa in Nigeria.
          </h1>
          <p className={`${paragraph} text-white/75 mt-4`}>
            Choose the channel that fits your enquiry. Safety reports, medical
            information requests, and HCP access are handled on their own dedicated
            channels; everything else can be sent through the form below.
          </p>

          <div className="mt-12 grid grid-cols-4 gap-[38px] border-y border-white/10 py-[26px] pb-[34px] max-[1080px]:grid-cols-2 max-[720px]:grid-cols-1">
            {contactChannels.map((channel) => (
              <article className="grid grid-cols-[28px_minmax(0,1fr)] gap-[18px]" key={channel.title}>
                <div className="pt-0.5 text-xl text-white/90">{channel.icon}</div>
                <div>
                  <h3 className="my-2 text-heading-7 font-[raleway] text-white">{channel.title}</h3>
                  <p className={"text-body-sm text-white/60"}>{channel.body}</p>
                </div>
              </article>
            ))}
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="up" className="bg-[#f4f8fb]">
        <LayoutWrapper className="grid min-h-[760px] place-items-center py-[108px] max-[720px]:min-h-0 max-[720px]:py-[60px]">
          <div className="grid w-[min(100%,600px)] gap-8">
            <div>
              <h2 className={h2}>Send us a message</h2>
              <p className={`${paragraph} mt-[22px]`}>
                For general and business enquiries only. For safety reports or medical
                information, please use the dedicated channels above.
              </p>
            </div>
            <ContactForm />
          </div>
        </LayoutWrapper>
      </section>

      <SiteFooter />
    </div>
  );
}
