import type { Metadata } from "next";
import { ArrowRightOutlined } from "@ant-design/icons";
import LayoutWrapper from "@/components/LayoutWrapper";
import { PageCta } from "@/components/landing/PageCta";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { IMAGES } from "@/utils/constants";

export const metadata: Metadata = {
  title: "Dexa in Nigeria | Dexa Nigeria",
  description:
    "Learn how Dexa in Nigeria delivers quality-assured medicines and health products with integrity."
};

const kicker = "text-caption font-medium uppercase mb-4 tracking-[0.4px]";
const h2 = "m-0 text-heading-3 font-semibold text-brand-500";
const paragraph = "m-0 text-[14px] font-normal leading-5 tracking-[0.15px] text-gray-captionGray";
const cardClass = "rounded-[24px] border border-[#dce4e7] p-6";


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

function PhotoPanel({
  alt,
  className = "",
  src
}: {
  alt: string;
  className?: string;
  src: string;
}) {
  return (
    <div className={`overflow-hidden rounded-lg bg-[#dce4e7] ${className}`}>
      <img className="h-full min-h-[inherit] w-full object-cover" src={src} alt={alt} />
    </div>
  );
}

export default function DexaNigeriaPage() {
  return (
    <div className="overflow-hidden bg-[#f3f7fc]">
      <section data-motion="left" className="bg-[#a52823] text-white">
        <LayoutWrapper className="grid grid-cols-[minmax(320px,0.94fr)_minmax(0,1fr)] items-center gap-16 py-[72px] pb-[84px] max-[1080px]:grid-cols-1 max-[720px]:gap-9 max-[720px]:py-12">
          <PhotoPanel
            alt="Healthcare professional speaking with a patient in a pharmacy"
            className="min-h-[438px] max-[720px]:min-h-[300px]"
            src={IMAGES.doctorPatient}
          />
          <div>
            <p className="m-0 mb-5 inline-flex items-center gap-4 font-[poppins] text-caption font-semibold uppercase text-white/70 before:block before:h-px before:w-10 before:bg-white/55">
              About Dexa in Nigeria
            </p>
            <h1 className="m-0 text-heading-2 text-white font-bold">
              Trusted medicines, delivered with integrity.
            </h1>
            <p className="mt-6 text-body-md text-white/75">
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
                  <span className="font-inter text-[11px] font-semibold uppercase tracking-normal text-white/50">{label}</span>
                  <strong className="mt-2 block text-body-sm font-inter font-medium text-white">{value}</strong>
                </div>
              ))}
            </div>
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="up">
        <LayoutWrapper className="grid grid-cols-[minmax(0,1fr)_minmax(320px,1fr)] items-center gap-16 py-[88px] max-[1080px]:grid-cols-1 max-[720px]:py-14">
          <div>
            <p className="max-w-[548px] text-[16px] font-normal leading-6 tracking-[0.15px] text-[#333333]">
              As part of Dexa Group, we provide access to rigorously tested medicines
              and health products, backed by decades of pharmaceutical research,
              manufacturing, and quality systems.
            </p>
            <div className="mt-8 grid max-w-[548px] grid-cols-2 gap-5 max-[720px]:grid-cols-1">
              <div className="border-t border-[#dce4e7] pt-5">
                <h3 className="m-0 mb-2 font-display text-heading-7 font-bold capitalize text-[#a52823]">Patients</h3>
                <p className={paragraph}>People across Nigeria who depend on safe, effective medicines and health products.</p>
              </div>
              <div className="border-t border-[#dce4e7] pt-5">
                <h3 className="m-0 mb-2 font-display text-heading-7 font-bold capitalize text-[#a52823]">Healthcare Professionals</h3>
                <p className={paragraph}>Doctors, pharmacists, and specialists who require verified product and safety data.</p>
              </div>
            </div>
          </div>
          <PhotoPanel
            alt="Healthcare professionals reviewing clinical information"
            className="min-h-[438px] max-[720px]:min-h-[300px]"
            src={IMAGES.doctorNurse}
          />
        </LayoutWrapper>
      </section>

      <section data-motion="up" className="bg-white py-[82px] max-[720px]:py-14">
        <LayoutWrapper>
          <p className={kicker}>What we do</p>
          <h2 className={`${h2} max-w-[50%] max-md:max-w-full`}>What we do in the Nigerian healthcare market.</h2>
          <p className="mt-4 text-body-md text-gray-bodyText">Three areas define our presence and commitment in Nigeria.</p>
          <div className="mt-8 grid grid-cols-3 gap-6 max-[1080px]:grid-cols-2 max-[720px]:grid-cols-1">
            {workAreas.map((area) => (
              <article className={cardClass} key={area.title}>
                <h3 className="m-0 mb-2 text-heading-7 font-semibold font-manrope text-[#17304d]">{area.title}</h3>
                <p className={paragraph}>{area.body}</p>
              </article>
            ))}
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="up">
        <LayoutWrapper className="grid grid-cols-[minmax(320px,1fr)_minmax(0,1fr)] items-center gap-16 py-[88px] max-[1080px]:grid-cols-1 max-[720px]:py-14">
          <PhotoPanel
            alt="Healthcare professional discussing medicine information with a patient"
            className="min-h-[548px] max-[720px]:min-h-[320px]"
            src={IMAGES.doctorPatient}
          />
          <div>
            <p className={kicker}>Our approach</p>
            <h2 className={h2}>The principles behind our work in Nigeria.</h2>
            <div className="mt-8 divide-y divide-[#dce4e7] border-t border-[#dce4e7]">
              {principles.map((item) => (
                <div className="py-5" key={item.title}>
                  <h3 className="m-0 mb-2 text-heading-7 font-semibold font-manrope text-gray-darkCharcoal">{item.title}</h3>
                  <p className={paragraph}>{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="up" className="bg-white py-[76px] max-[720px]:py-14">
        <LayoutWrapper>
          <p className={kicker}>Who we serve</p>
          <h2 className={h2}>Who we serve in Nigeria.</h2>
          <div className="mt-8 grid grid-cols-3 gap-8 border-t border-[#dce4e7] pt-6 max-[900px]:grid-cols-1">
            {audiences.map((audience) => (
              <article key={audience.title}>
                <h3 className="m-0 mb-2 text-heading-7 font-semibold font-manrope text-[#17304d]">{audience.title}</h3>
                <p className={paragraph}>{audience.body}</p>
                <a className="mt-4 inline-flex items-center gap-2 text-body-md text-brand-500 font-bold font-[raleway]" href={audience.link === "Access HCP Portal" ? "/hcp-access" : audience.link === "Contact Us" ? "/contact" : "/#products"}>
                  {audience.link} <ArrowRightOutlined />
                </a>
              </article>
            ))}
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="right" className="bg-[#e6eff9]">
        <LayoutWrapper className="grid grid-cols-[minmax(0,1fr)_minmax(320px,0.65fr)] gap-12 py-[70px] max-[900px]:grid-cols-1 max-[720px]:py-14">
          <div>
            <p className={kicker}>Part of Dexa Group</p>
            <h2 className={`${h2} text-navy-500`}>
              Backed by more than five decades of pharmaceutical experience.
            </h2>
            <p className='mt-2 text-body-md text-gray-darkCharcoal'>
              Our work in Nigeria is underpinned by the research, development,
              manufacturing, and pharmaceutical expertise of Dexa Group, established in
              Indonesia in 1969.
            </p>
          </div>
          <div className="grid content-center gap-6">
            <div className="border-b border-[#07315f66] pb-4">
              <span className="font-manrope text-[10px] font-extrabold uppercase text-[#566675]">Established</span>
              <p className="m-0 mt-1 text-[14px] font-semibold text-[#333333]">Indonesia, 1969</p>
            </div>
            <div>
              <span className="font-manrope text-[10px] font-extrabold uppercase text-[#566675]">Focus</span>
              <p className="m-0 mt-1 text-[14px] font-semibold text-[#333333]">Research, development and manufacturing</p>
            </div>
            <a className="ds-btn ds-btn-md ds-btn-navy w-max" href="/about/dexa-international">
              Discover Dexa International <ArrowRightOutlined />
            </a>
          </div>
        </LayoutWrapper>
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
