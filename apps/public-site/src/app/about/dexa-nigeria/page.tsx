import type { Metadata } from "next";
import { ArrowRightOutlined } from "@ant-design/icons";
import { PlaceholderImage } from "@repo/ui/placeholder-image";
import { PageCta } from "@/components/landing/PageCta";
import { SiteFooter } from "@/components/landing/SiteFooter";

export const metadata: Metadata = {
  title: "Dexa in Nigeria | Dexa Nigeria",
  description:
    "Learn how Dexa in Nigeria delivers quality-assured medicines and health products with integrity."
};

const pageWidth = "mx-auto w-[min(calc(100%_-_56px),1180px)] max-[720px]:w-[min(calc(100%_-_40px),1180px)]";
const kicker = "m-0 mb-3 text-[11px] font-black uppercase tracking-normal text-[#6e7d8e]";
const h2 = "m-0 font-display text-[clamp(32px,4vw,46px)] font-extrabold leading-tight text-[#c8322b]";
const paragraph = "m-0 text-[15px] font-semibold leading-normal text-[#5c6876]";
const cardClass = "rounded-[16px] border border-[#15314e1c] bg-white p-6 shadow-[0_14px_34px_rgba(21,49,78,0.04)]";

const workAreas = [
  {
    title: "Supplying quality-assured products",
    body: "We distribute Dexa Group medicines and health products through verified, authorized supply chains across Nigeria."
  },
  {
    title: "Supporting healthcare professionals",
    body: "We share accurate, evidence-based product and medical information with healthcare professionals upon request."
  },
  {
    title: "Operating safety channels",
    body: "We provide dedicated channels for reporting side effects, product quality concerns, and medical enquiries."
  }
];

const principles = [
  {
    title: "Quality",
    body: "Every product we distribute meets strict quality and safety standards from sourcing through delivery."
  },
  {
    title: "Science",
    body: "All product communications are grounded in scientific evidence and regulatory-approved information."
  },
  {
    title: "Responsible Communication",
    body: "We share only verified, factual information and do not make unapproved promotional claims."
  }
];

const audiences = [
  {
    title: "Patients",
    body: "Individuals and families seeking reliable access to safe, tested medicines and health products.",
    link: "Product Information"
  },
  {
    title: "Healthcare Professionals",
    body: "Medical practitioners who need detailed, science-backed product data to support clinical decisions.",
    link: "Access HCP Portal"
  },
  {
    title: "Pharmacies And Distributors",
    body: "Authorized supply chain partners who deliver our products to communities across Nigeria.",
    link: "Contact Us"
  }
];

export default function DexaNigeriaPage() {
  return (
    <div className="overflow-hidden bg-[#f4f8fb]">
      <section className="bg-[#af2925] text-white">
        <div className={`${pageWidth} grid grid-cols-[minmax(360px,0.95fr)_minmax(0,1fr)] items-center gap-12 py-[72px] pb-[82px] max-[1080px]:grid-cols-1`}>
          <div className="[&>div]:min-h-[390px] [&>div]:rounded-[14px] [&>div]:border-0 max-[720px]:[&>div]:min-h-[300px]">
            <PlaceholderImage label="Pharmacy consultation image placeholder" />
          </div>
          <div>
            <p className="m-0 mb-5 inline-flex items-center gap-4 text-[11px] font-black uppercase text-white/72 before:block before:h-px before:w-10 before:bg-white/70">
              About Dexa in Nigeria
            </p>
            <h1 className="m-0 max-w-[560px] font-display text-[clamp(42px,5vw,64px)] font-extrabold leading-tight text-white">
              Trusted medicines, delivered with integrity.
            </h1>
            <p className="mt-6 max-w-[520px] text-[16px] font-semibold leading-relaxed text-white/76">
              Dexa in Nigeria brings quality-assured medicines and health products
              to patients, healthcare professionals, and pharmacies across the country.
            </p>
            <div className="mt-9 grid max-w-[520px] grid-cols-3 gap-8 max-[720px]:grid-cols-1">
              {[
                ["Parent Group", "Dexa Group"],
                ["Group Headquarters", "Indonesia"],
                ["Market Focus", "Nigeria"]
              ].map(([label, value]) => (
                <div key={label}>
                  <span className="text-[10px] font-black uppercase tracking-[0.08em] text-white/38">{label}</span>
                  <strong className="mt-2 block text-sm font-extrabold text-white">{value}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className={`${pageWidth} grid grid-cols-[minmax(0,0.95fr)_minmax(360px,1.05fr)] items-center gap-[78px] py-[88px] max-[1080px]:grid-cols-1`}>
        <div>
          <p className="max-w-[560px] text-[16px] font-semibold leading-relaxed text-[#3f4c5b]">
            As part of Dexa Group, we provide access to rigorously tested medicines
            and health products, backed by decades of pharmaceutical research,
            manufacturing, and quality systems.
          </p>
          <div className="mt-8 grid max-w-[560px] grid-cols-2 gap-6 border-t border-[#15314e1f] pt-6 max-[720px]:grid-cols-1">
            <div>
              <h3 className="mb-2 text-base font-black text-[#c8322b]">Patients</h3>
              <p className={paragraph}>People across Nigeria who depend on safe, effective medicines and health products.</p>
            </div>
            <div>
              <h3 className="mb-2 text-base font-black text-[#c8322b]">Healthcare Professionals</h3>
              <p className={paragraph}>Doctors, pharmacists, and specialists who require verified product and safety data.</p>
            </div>
          </div>
        </div>
        <div className="[&>div]:min-h-[380px] [&>div]:rounded-[16px] [&>div]:border-0">
          <PlaceholderImage label="Healthcare professionals image placeholder" />
        </div>
      </section>

      <section className="bg-white py-[82px]">
        <div className={pageWidth}>
          <p className={kicker}>What we do</p>
          <h2 className={`${h2} max-w-[520px]`}>What we do in the Nigerian healthcare market.</h2>
          <p className="mt-4 text-[15px] font-semibold text-[#5c6876]">Three areas define our presence and commitment in Nigeria.</p>
          <div className="mt-8 grid grid-cols-3 gap-6 max-[1080px]:grid-cols-2 max-[720px]:grid-cols-1">
            {workAreas.map((area) => (
              <article className={cardClass} key={area.title}>
                <h3 className="m-0 mb-2 text-base font-black text-[#243548]">{area.title}</h3>
                <p className={paragraph}>{area.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className={`${pageWidth} grid grid-cols-[minmax(360px,1fr)_minmax(0,1fr)] items-center gap-[74px] py-[86px] max-[1080px]:grid-cols-1`}>
        <div className="[&>div]:min-h-[480px] [&>div]:rounded-[16px] [&>div]:border-0 max-[720px]:[&>div]:min-h-[320px]">
          <PlaceholderImage label="Healthcare guidance image placeholder" />
        </div>
        <div>
          <p className={kicker}>Our approach</p>
          <h2 className={h2}>The principles behind our work in Nigeria.</h2>
          <div className="mt-8 divide-y divide-[#15314e1a]">
            {principles.map((item) => (
              <div className="py-5 first:pt-0" key={item.title}>
                <h3 className="m-0 mb-2 text-base font-black text-[#243548]">{item.title}</h3>
                <p className={paragraph}>{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white py-[76px]">
        <div className={pageWidth}>
          <p className={kicker}>Who we serve</p>
          <h2 className={h2}>Who we serve in Nigeria.</h2>
          <div className="mt-8 grid grid-cols-3 gap-8 border-t border-[#15314e24] pt-6 max-[900px]:grid-cols-1">
            {audiences.map((audience) => (
              <article key={audience.title}>
                <h3 className="m-0 mb-2 text-base font-black text-[#243548]">{audience.title}</h3>
                <p className={paragraph}>{audience.body}</p>
                <a className="mt-4 inline-flex items-center gap-2 text-[13px] font-black text-[#c8322b]" href={audience.link === "Access HCP Portal" ? "/hcp-access" : audience.link === "Contact Us" ? "/contact" : "/#products"}>
                  {audience.link} <ArrowRightOutlined />
                </a>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#e8f4ff]">
        <div className={`${pageWidth} grid grid-cols-[minmax(0,1fr)_minmax(340px,0.65fr)] gap-12 py-[70px] max-[900px]:grid-cols-1`}>
          <div>
            <p className={kicker}>Part of Dexa Group</p>
            <h2 className="m-0 max-w-[520px] font-display text-[clamp(34px,4vw,48px)] font-extrabold leading-tight text-[#07315f]">
              Backed by more than five decades of pharmaceutical experience.
            </h2>
            <p className="mt-5 max-w-[560px] text-[15px] font-semibold leading-normal text-[#334256]">
              Our work in Nigeria is underpinned by the research, development,
              manufacturing, and pharmaceutical expertise of Dexa Group, established in
              Indonesia in 1969.
            </p>
          </div>
          <div className="grid content-center gap-6">
            <div className="border-b border-[#07315f66] pb-4">
              <span className="text-[10px] font-black uppercase text-[#607386]">Established</span>
              <p className="m-0 mt-1 text-sm font-bold text-[#243548]">Indonesia, 1969</p>
            </div>
            <div>
              <span className="text-[10px] font-black uppercase text-[#607386]">Focus</span>
              <p className="m-0 mt-1 text-sm font-bold text-[#243548]">Research, development and manufacturing</p>
            </div>
            <a className="ds-btn ds-btn-md ds-btn-navy w-max" href="/about/dexa-international">
              Discover Dexa International <ArrowRightOutlined />
            </a>
          </div>
        </div>
      </section>

      <div className="bg-[#fff0f0]">
        <PageCta
          title="Looking for product or safety information?"
          body="Browse our product portfolio, learn about our standards, or reach out to the right team."
        />
      </div>
      <SiteFooter />
    </div>
  );
}
