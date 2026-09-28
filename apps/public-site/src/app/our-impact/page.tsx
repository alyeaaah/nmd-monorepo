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

const kicker = "m-0 mb-3 text-[11px] font-black uppercase tracking-normal text-[#8b9bb0]";
const h2 = "m-0 font-display text-[clamp(32px,4vw,48px)] font-extrabold leading-tight text-[#c8322b]";
const paragraph = "m-0 text-[15px] font-semibold leading-normal text-[#5c6876]";
const primaryPill = "ds-btn ds-btn-md ds-btn-primary max-[720px]:w-full";

export default function OurImpactPage() {
  return (
    <div className="overflow-hidden bg-[#f4f8fb]">
      <section className="bg-[#061f35] bg-[radial-gradient(circle_at_18%_20%,rgba(31,73,103,0.42),transparent_28%)] text-white">
        <LayoutWrapper className="grid grid-cols-[minmax(0,0.95fr)_minmax(430px,1.05fr)] items-center gap-[88px] py-[84px] pb-[86px] max-[1080px]:grid-cols-1 max-[720px]:py-[62px]">
        <div className="max-w-[560px]">
          <p className={`${kicker} text-white/80`}>Our Impact</p>
          <h1 className="m-0 font-display text-[clamp(42px,5vw,64px)] font-extrabold leading-tight text-white">
            What we stand for in Nigeria.
          </h1>
          <p className="mt-[22px] text-[17px] font-semibold leading-relaxed text-white/70">
            These are the standards we hold ourselves to as we grow our presence in
            Nigeria, not a record of past wins, but a framework for how we operate
            every day.
          </p>
          <a className={`${primaryPill} mt-[34px]`} href="#principles">
            See Our Commitments
          </a>
        </div>
        <div className="[&>div]:min-h-[460px] [&>div]:rounded-[18px] [&>div]:border-0 max-[720px]:[&>div]:min-h-[300px]">
          <PlaceholderImage label="Healthcare professionals image placeholder" />
        </div>
        </LayoutWrapper>
      </section>

      <section id="principles">
        <LayoutWrapper className="py-[88px]">
        <div className="border-b border-[#15314e1f] pb-[34px]">
          <p className={kicker}>Our principles</p>
          <h2 className={h2}>What drives us</h2>
        </div>
        <div className="grid grid-cols-4 gap-6 pt-[34px] max-[1080px]:grid-cols-2 max-[720px]:grid-cols-1">
          {principles.map((item, index) => (
            <article className="min-h-[204px] rounded-[18px] border border-[#15314e1c] bg-white/85 p-7 shadow-[0_16px_38px_rgba(21,49,78,0.05)]" key={item.title}>
              <span className="text-[11px] font-black uppercase text-[#c8322b]">{String(index + 1).padStart(2, "0")}</span>
              <h3 className="mt-[22px] mb-2.5 text-lg font-black leading-tight text-[#243548]">{item.title}</h3>
              <p className={paragraph}>{item.body}</p>
            </article>
          ))}
        </div>
        </LayoutWrapper>
      </section>

      <section>
        <LayoutWrapper className="pt-5 pb-[84px]">
        <div className="border-b border-[#15314e1f] pb-[34px]">
          <p className={kicker}>How this looks in practice</p>
          <h2 className={h2}>How we put it into action</h2>
        </div>

        <div className="grid grid-cols-[minmax(390px,0.95fr)_minmax(0,1.05fr)] items-center gap-[72px] pt-[38px] max-[1080px]:grid-cols-1">
          <div className="grid grid-cols-2 items-end gap-[18px] max-[720px]:grid-cols-1">
            <div className="[&>div]:min-h-[360px] [&>div]:rounded-[18px] [&>div]:border-0 max-[720px]:[&>div]:min-h-[300px]">
              <PlaceholderImage label="Clinical review image placeholder" />
            </div>
            <div className="translate-y-9 max-[720px]:translate-y-0 [&>div]:min-h-[360px] [&>div]:rounded-[18px] [&>div]:border-0 max-[720px]:[&>div]:min-h-[300px]">
              <PlaceholderImage label="Pharmacy consultation image placeholder" />
            </div>
          </div>
          <div className="grid gap-[22px]">
            {actions.map((item) => (
              <article className="grid grid-cols-[48px_minmax(0,1fr)] items-center gap-[18px] rounded-[18px] border border-[#15314e1c] bg-white p-6 shadow-[0_16px_34px_rgba(21,49,78,0.05)] max-[720px]:grid-cols-1" key={item.title}>
                <div className="grid h-[42px] w-[42px] place-items-center rounded-full bg-[#fde9e8] text-xl text-[#c8322b]">{item.icon}</div>
                <div>
                  <h3 className="mt-0 mb-1.5 text-lg font-black leading-tight text-[#243548]">{item.title}</h3>
                  <p className={paragraph}>{item.body}</p>
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="mt-[72px] grid grid-cols-[0.72fr_1.28fr] gap-12 border-t border-[#15314e1f] pt-[30px] max-[1080px]:grid-cols-1">
          <p className={kicker}>Looking ahead</p>
          <p className={paragraph}>
            We're actively building our presence in Nigeria. As local programmes,
            partnerships, and initiatives are confirmed and verified, we'll share them
            here. We only publish what we can stand behind.
          </p>
        </div>
        </LayoutWrapper>
      </section>

      <PageCta
        title="Have a question or a concern to report?"
        body="Use our safety channels, explore the products we distribute in Nigeria, or reach out to our team directly."
      />
      <SiteFooter />
    </div>
  );
}
