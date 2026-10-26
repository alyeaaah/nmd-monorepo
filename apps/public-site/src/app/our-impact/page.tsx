import type { Metadata } from "next";
import {
  BookOutlined,
  CheckCircleOutlined,
  FileDoneOutlined,
  SafetyCertificateOutlined
} from "@ant-design/icons";
import { PlaceholderImage } from "@repo/ui/placeholder-image";
import LayoutWrapper from "@/components/LayoutWrapper";
import { PageCta } from "@/components/landing/PageCta";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { IMAGES } from "@/utils/constants";

export const metadata: Metadata = {
  title: "Our Impact | Dexa Nigeria",
  description: "The principles and practices that guide Dexa's work in Nigeria."
};

const principles = [
  {
    title: "Accessible, Quality Medicines",
    body: "Patients in Nigeria deserve reliable access to rigorously tested medicines delivered through verified, authorized channels."
  },
  {
    title: "Informed Healthcare Professionals",
    body: "Clinicians make better decisions with better data. We share evidence-based product and safety information on request."
  },
  {
    title: "Proactive Safety Culture",
    body: "We don't wait for problems to find us. Dedicated channels exist for reporting adverse events, quality concerns, and medical enquiries."
  },
  {
    title: "Transparent Communication",
    body: "Every piece of information we publish is reviewed and verified. We never make promotional claims about prescription medicines to the public."
  }
];

const actions = [
  {
    title: "Verified Distribution Only",
    body: "Products reach Nigerian patients exclusively through regulated, authorized supply chains, no exceptions.",
    icon: <CheckCircleOutlined />
  },
  {
    title: "On-Demand Clinical Information",
    body: "Healthcare professionals in Nigeria can request detailed, referenced product and prescribing data at any time.",
    icon: <BookOutlined />
  },
  {
    title: "Open Safety Reporting",
    body: "Anyone can report a suspected side effect or product quality issue through our dedicated safety channels.",
    icon: <FileDoneOutlined />
  },
  {
    title: "No Unapproved Claims",
    body: "All public-facing content is fact-checked and approved. Promotional messaging about prescription medicines is never published.",
    icon: <SafetyCertificateOutlined />
  }
];

const kicker = "m-0 mb-3 inline-flex items-center text-body-xs font-medium uppercase tracking-normal text-white before:block before:h-px before:w-8 before:bg-white/80 before:mr-2";
// const h1 = "m-0 font-display text-[clamp(42px,5vw,64px)] font-extrabold leading-tight text-white";
const h1 = "text-heading-2 font-bold text-white";
const h2 = "text-heading-3 font-semibold text-brand-500";

const paragraph = "text-body-md text-gray-darkCharcoal";
const primaryPill = "ds-btn ds-btn-md ds-btn-primary max-md:w-full font-[raleway]";

export default function OurImpactPage() {
  return (
    <div className="overflow-hidden bg-[#f4f8fb]">
      <section data-motion="left" className="bg-[#061f35] bg-[radial-gradient(circle_at_18%_20%,rgba(31,73,103,0.42),transparent_28%)] text-white">
        <LayoutWrapper className="grid grid-cols-[minmax(0,0.95fr)_minmax(430px,1.05fr)] items-center gap-[88px] py-[84px] pb-[86px] max-lg:grid-cols-1 max-md:py-[62px]">
          <div className="max-w-[560px]">
            <p className={`${kicker} text-white/80`}>Our Impact</p>
            <h1 className={h1}>
              What we stand for in Nigeria.
            </h1>
            <p className={`${paragraph} text-white/75 mt-4 `}>
              These are the standards we hold ourselves to as we grow our presence in
              Nigeria, not a record of past wins, but a framework for how we operate
              every day.
            </p>
            <a className={`${primaryPill} mt-8 font-bold`} href="#principles">
              See Our Commitments
            </a>
          </div>
          <div className=" [&>img]:rounded-[18px]">
            <img src={IMAGES.doctorNurse} alt="Doctor and nurse working together in a clinic" />
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="up" id="principles">
        <LayoutWrapper className="py-[88px]">
          <div className="border-b border-[#15314e1f] pb-[34px]">
            <p className={`${kicker} !text-gray-darkCharcoal before:!hidden`}>Our principles</p>
            <h2 className={h2}>What drives us</h2>
          </div>
          <div className="grid grid-cols-4 gap-6 pt-[34px] max-lg:grid-cols-2 max-md:grid-cols-1">
            {principles.map((item, index) => (
              <article className="min-h-[204px] rounded-[18px] border border-[#15314e1c] bg-white/85 p-7 shadow-[0_16px_38px_rgba(21,49,78,0.05)]" key={item.title}>
                <span className="text-[12px] font-medium uppercase text-[#c8322b]">{String(index + 1).padStart(2, "0")}</span>
                <h3 className="my-2 text-heading-7 font-[raleway] pr-2">{item.title}</h3>
                <p className={'text-body-sm text-gray-captionGray'}>{item.body}</p>
              </article>
            ))}
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="up">
        <LayoutWrapper className="pt-5 pb-[84px]">
          <div className="border-b border-[#15314e1f] pb-[34px]">
            <p className={`${kicker} before:!hidden !text-gray-darkCharcoal`}>How this looks in practice</p>
            <h2 className={h2}>How we put it into action</h2>
          </div>

          <div className="grid grid-cols-[minmax(390px,0.95fr)_minmax(0,1.05fr)] items-center gap-[72px] pt-[38px] max-lg:grid-cols-1">
            <div className="grid grid-cols-2 h-full items-end gap-[18px] max-md:grid-cols-1">
              <div className="h-full flex">
                <img src={IMAGES.doctorNurse} alt="Healthcare team reviewing patient care" className="rounded-3xl mb-8 object-cover" />
              </div>
              <div className="h-full flex">
                <img src={IMAGES.doctorPatient} alt="Doctor speaking with a patient" className="rounded-3xl mt-8 object-cover" />
              </div>
            </div>
            <div className="grid gap-[22px]">
              {actions.map((item) => (
                <article className="grid grid-cols-[48px_minmax(0,1fr)] items-center gap-[18px] rounded-[18px] border border-[#15314e1c] bg-white p-6 shadow-[0_16px_34px_rgba(21,49,78,0.05)] max-md:grid-cols-1" key={item.title}>
                  <div className="grid h-[42px] w-[42px] place-items-center rounded-full bg-[#fde9e8] text-xl text-[#c8322b]">{item.icon}</div>
                  <div className="gap-1 flex flex-col">
                    <h3 className="text-heading-7 font-[raleway]">{item.title}</h3>
                    <p className={"text-body-sm text-gray-captionGray"}>{item.body}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>

          <div className="mt-[72px] grid grid-cols-[0.72fr_1.28fr] gap-12 border-t border-[#15314e1f] pt-[30px] max-lg:grid-cols-1">
            <p className={`${kicker} !text-gray-darkCharcoal before:!hidden !items-start`}>Looking ahead</p>
            <p className={'text-body-md text-gray-bodyText'}>
              We're actively building our presence in Nigeria. As local programmes,
              partnerships, and initiatives are confirmed and verified, we'll share them
              here. We only publish what we can stand behind.
            </p>
          </div>
        </LayoutWrapper>
      </section>
      <div className="bg-[#fff0f0]">
        <PageCta
          title="Have a question or a concern to report?"
          body="Use our safety channels, explore the products we distribute in Nigeria, or reach out to our team directly."
        />
      </div>
      <SiteFooter />
    </div>
  );
}
