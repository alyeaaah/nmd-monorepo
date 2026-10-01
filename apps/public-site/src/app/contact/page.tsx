import type { Metadata } from "next";
import {
  BankOutlined,
  ExperimentOutlined,
  SafetyCertificateOutlined,
  WarningOutlined
} from "@ant-design/icons";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";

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

const inputClass = "h-[42px] w-full rounded-xl border border-[#15314e24] bg-white px-3.5 py-3 text-sm font-medium text-[#17304d] shadow-[inset_0_0_0_1px_rgba(21,49,78,0.02),0_2px_5px_rgba(21,49,78,0.05)] outline-none placeholder:text-[#a7afb9]";
const labelClass = "mt-[22px] grid gap-2 text-[15px] font-bold text-[#2e3743]";

export default function ContactPage() {
  return (
    <div className="overflow-hidden bg-[#f4f8fb]">
      <section className="bg-[#061f35] text-white">
        <LayoutWrapper className="py-[92px] pb-[82px] max-[720px]:py-16">
          <p className="m-0 mb-3 text-[11px] font-black uppercase tracking-normal text-white/80">Contact</p>
          <h1 className="m-0 font-display text-[clamp(42px,5vw,66px)] font-extrabold leading-tight text-white">
            Get in touch with Dexa in Nigeria.
          </h1>
          <p className="mt-6 max-w-[1120px] text-lg font-semibold leading-relaxed text-white/70">
            Choose the channel that fits your enquiry. Safety reports, medical
            information requests, and HCP access are handled on their own dedicated
            channels; everything else can be sent through the form below.
          </p>

          <div className="mt-12 grid grid-cols-4 gap-[38px] border-y border-white/10 py-[26px] pb-[34px] max-[1080px]:grid-cols-2 max-[720px]:grid-cols-1">
            {contactChannels.map((channel) => (
              <article className="grid grid-cols-[28px_minmax(0,1fr)] gap-[18px]" key={channel.title}>
                <div className="pt-0.5 text-xl text-white/90">{channel.icon}</div>
                <div>
                  <h2 className="m-0 text-lg font-black leading-tight text-white">{channel.title}</h2>
                  <p className="mt-2 mb-0 text-base font-semibold leading-normal text-white/60">{channel.body}</p>
                </div>
              </article>
            ))}
          </div>
        </LayoutWrapper>
      </section>

      <section className="bg-[#f4f8fb]">
        <LayoutWrapper className="grid min-h-[760px] place-items-center py-[108px] max-[720px]:min-h-0 max-[720px]:py-[60px]">
        <form className="w-[min(100%,600px)] rounded-[18px] border border-[#15314e1f] bg-white px-[42px] py-10 shadow-[0_18px_42px_rgba(21,49,78,0.05)] max-[720px]:px-[22px] max-[720px]:py-[30px]">
          <h2 className="m-0 font-display text-[28px] font-extrabold text-[#c8322b]">Send us a message</h2>
          <p className="mt-[22px] mb-[30px] text-sm font-semibold leading-normal text-[#414b57]">
            For general and business enquiries only. For safety reports or medical
            information, please use the dedicated channels above.
          </p>

          <div className="grid grid-cols-2 gap-[18px] max-[720px]:grid-cols-1">
            <label className="grid gap-2 text-[15px] font-bold text-[#2e3743]">
              <span>Full name</span>
              <input className={inputClass} name="name" placeholder="Your name" type="text" />
            </label>
            <label className="grid gap-2 text-[15px] font-bold text-[#2e3743]">
              <span>Organization</span>
              <input className={inputClass} name="organization" placeholder="Company or institution" type="text" />
            </label>
          </div>

          <label className={labelClass}>
            <span>Topic</span>
            <select className={inputClass} name="topic" defaultValue="">
              <option value="" disabled>Select an option</option>
              <option value="business">Business enquiry</option>
              <option value="distribution">Distribution</option>
              <option value="partnership">Partnership</option>
              <option value="other">Other</option>
            </select>
          </label>

          <label className={labelClass}>
            <span>Email</span>
            <input className={inputClass} name="email" placeholder="you@example.com" type="email" />
          </label>

          <label className={labelClass}>
            <span>Message</span>
            <textarea
              className="min-h-[122px] w-full resize-y rounded-xl border border-[#15314e24] bg-white px-3.5 py-3 text-sm font-medium text-[#17304d] shadow-[inset_0_0_0_1px_rgba(21,49,78,0.02),0_2px_5px_rgba(21,49,78,0.05)] outline-none placeholder:text-[#a7afb9]"
              name="message"
              placeholder="How can we help?"
              rows={6}
            />
          </label>

          <button className="ds-btn ds-btn-md ds-btn-primary mt-6 w-full" type="submit">Submit</button>
        </form>
        </LayoutWrapper>
      </section>

      <SiteFooter />
    </div>
  );
}
