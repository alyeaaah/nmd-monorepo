import type { Metadata } from "next";
import { ArrowRightOutlined, ExportOutlined, TrophyOutlined } from "@ant-design/icons";
import { PlaceholderImage } from "@repo/ui/placeholder-image";
import LayoutWrapper from "@/components/LayoutWrapper";
import { DexaInternationalMap } from "@/components/landing/DexaInternationalMap";
import { PageCta } from "@/components/landing/PageCta";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { IMAGES } from "@/utils/constants";

export const metadata: Metadata = {
  title: "Dexa International | Dexa Nigeria",
  description:
    "Explore Dexa Group's international research, manufacturing, recognition, and global pharmaceutical companies."
};

const kicker = "text-caption font-medium uppercase mb-4 tracking-[0.4px] text-[#6e7d8e]";
const heading = "m-0 text-heading-3 font-semibold";
const paragraph = "m-0 text-[14px] font-normal leading-5 tracking-[0.15px] text-gray-captionGray";

const awards = [
  ["Ministry of Trade - 2005, 2017-2019, 2021", "Primaniyarta Award", "Recognized in 2005, 2017-2019, and 2021."],
  ["PPM - 2018", "Outstanding Corporate Innovator", "Recognition from the Product Development and Management Association in 2018."],
  ["Warta Ekonomi - 2017-2022", "Indonesia's Most Admired Companies", "Recognized annually from 2017 to 2022."],
  ["Ministry of Industry - 2021, 2024-2025", "Indonesia Halal Industry Awards", "Recognized by the Ministry of Industry in 2021, 2024, and 2025."],
  ["Marketing Magazine - 2009-2020, 2022-2024", "Top Brand for Kids", "Recognized from 2009 to 2020 and from 2022 to 2024."],
  ["Food and Drug Agency Indonesia - 2026", "BPOM Achievement Award", "Recognition from Indonesia's Food and Drug Agency in 2026."]
];

const operatingNotes = [
  {
    title: "Global Distribution",
    body: "Our supply chain connects Indonesian production sites to healthcare systems across Southeast Asia and Africa.",
    imageUrl: IMAGES.distribution
  },
  {
    title: "Scientific Foundation",
    body: "DLBS anchors our innovation pipeline, translating biomolecular research into medicines that reach patients.",
    imageUrl: IMAGES.foundation
  }
];

// Profile URLs as linked from dexagroup.com's own company list (TC-WEB-PUB-12).
const companies = [
  ["Dexa Medica", "One of Indonesia's largest pharmaceutical companies, with manufacturing research and development at the core business.", IMAGES.companyDexaMedica, "https://www.dexagroup.com/dexa-medica"],
  ["Ferron Par Pharmaceuticals", "Provides pharmaceutical production, development, marketing, and contract manufacturing capabilities.", IMAGES.companyFerron, "https://www.dexagroup.com/ferron-par-pharmaceuticals"],
  ["Fonko International Pharmaceuticals", "Manufactures and supplies oncology products, including sterile injectables, tablets, and capsules.", IMAGES.companyFonko, "https://www.dexagroup.com/fonko-international-pharmaceuticals"],
  ["Beta Pharmacon", "Supports Indonesia's National Health Insurance program with quality and affordable pharmaceuticals.", IMAGES.companyBeta, "https://www.dexagroup.com/beta-pharmacon"],
  ["Anugrah Amartha Global", "Provides toll manufacturing using modern technology across multiple pharmaceutical dosage forms.", IMAGES.companyAmartha, "https://www.amarthaglobal.com/"]
] as const;

function AwardItem({ item }: { item: (typeof awards)[number] }) {
  return (
    <article className="grid grid-cols-[48px_minmax(0,1fr)] gap-5 border-b border-[#15314e17] pb-6">
      <div className="grid h-12 w-12 place-items-center rounded-full bg-[#fff0ed] text-xl text-[#c8322b]">
        <TrophyOutlined />
      </div>
      <div>
        <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.4px] text-[#c8322b]">{item[0]}</p>
        <h3 className="m-0 mt-2 text-heading-7 font-semibold font-manrope text-[#243548]">{item[1]}</h3>
        <p className="m-0 mt-1 text-[14px] font-normal leading-5 tracking-[0.15px] text-gray-captionGray">{item[2]}</p>
      </div>
    </article>
  );
}

function CompanyCard({ company, index }: { company: (typeof companies)[number]; index: number }) {
  return (
    <article className="overflow-hidden rounded-[16px] border border-[#97b9d3] bg-white shadow-[0_16px_38px_rgba(21,49,78,0.06)]">
      <img className="aspect-video w-full object-cover" src={company[2]} alt={company[0]} />
      <div className="p-5">
        <h3 className="m-0 text-heading-7 font-semibold font-manrope text-[#243548]">{company[0]}</h3>
        <p className="mt-2 mb-5 text-[14px] font-normal leading-5 tracking-[0.15px] text-gray-captionGray">{company[1]}</p>
        <a
          className="ds-btn ds-btn-sm ds-btn-outline w-full"
          href={company[3]}
          target="_blank"
          rel="noreferrer"
          aria-label={`Visit ${company[0]} profile (opens in a new tab)`}
        >
          Visit Profile <ExportOutlined />
        </a>
      </div>
    </article>
  );
}

export default function DexaInternationalPage() {
  return (
    <div className="overflow-hidden bg-white">
      <section data-motion="left" className="bg-[#06213a] text-white">
        <LayoutWrapper className="grid grid-cols-[minmax(260px,0.42fr)_minmax(0,0.9fr)] gap-[54px] py-[54px] pb-[72px] max-lg:grid-cols-1">
          <div className="pt-8">
            <p className="m-0 mb-5 inline-flex items-center gap-4 font-[poppins] text-caption font-semibold uppercase text-white/70 before:block before:h-px before:w-10 before:bg-white/55">Dexa International</p>
            <h1 className={`${heading} text-white`}>
              Five decades of pharmaceutical excellence. One global reach.
            </h1>
            <p className="mt-6 text-body-md font-normal text-white/75">
              Founded in Indonesia in 1969, Dexa Group develops, manufactures, and
              distributes medicines across international markets, bringing trusted
              healthcare to Nigeria and beyond.
            </p>
            <div className="mt-9 grid grid-cols-2 gap-7">
              <div>
                <span className="font-inter text-[11px] font-semibold uppercase tracking-normal text-white/50">Headquarters</span>
                <strong className="mt-2 block text-body-sm font-inter font-medium text-white">Indonesia</strong>
              </div>
              <div>
                <span className="font-inter text-[11px] font-semibold uppercase tracking-normal text-white/50">Established</span>
                <strong className="mt-2 block text-body-sm font-inter font-medium text-white">1969</strong>
              </div>
            </div>
            <div className="mt-7 grid gap-3">
              <a className="ds-btn ds-btn-md ds-btn-primary w-max" href="/about/dexa-nigeria">
                Dexa in Nigeria <ArrowRightOutlined />
              </a>
              <a className="ds-btn ds-btn-md ds-btn-white w-max" href="https://www.dexagroup.com" target="_blank" rel="noreferrer">
                Visit Dexagroup.Com <ExportOutlined />
              </a>
            </div>
          </div>

          <DexaInternationalMap />
        </LayoutWrapper>
      </section>

      <section data-motion="up" className="bg-[#fff7f7]">
        <LayoutWrapper className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] gap-14 py-[70px] max-lg:grid-cols-1">
          <div>
            <p className={kicker}>Our parent company</p>
            <h2 className={`${heading} text-brand-500`}>Built on research. Driven by quality. Delivered worldwide.</h2>
          </div>
          <p className="self-center text-[16px] font-normal leading-6 tracking-[0.15px] text-[#333333]">
            Dexa Group spans prescription medicines, consumer health, and pioneering
            natural-product science.
          </p>
        </LayoutWrapper>
      </section>

      <section data-motion="up">
        <LayoutWrapper className="py-[78px]">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-8 max-md:grid-cols-1">
            <div>
              <p className={kicker}>Recognition</p>
              <h2 className={`${heading} text-brand-500 max-w-[50%] max-md:max-w-full`}>Awards earned over five decades.</h2>
              <p className="mt-4 text-body-md text-gray-bodyText">Independently verified recognition from government bodies, industry associations, and trade publications.</p>
            </div>
            <a className="ds-btn ds-btn-sm ds-btn-outline" href="https://www.dexagroup.com" target="_blank" rel="noreferrer">
              See All Awards <ExportOutlined />
            </a>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-x-16 gap-y-7 max-lg:grid-cols-1">
            {awards.map((award) => (
              <AwardItem item={award} key={award[1]} />
            ))}
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="right" className="bg-[#f4f8fb] py-[72px]">
        <LayoutWrapper className="grid grid-cols-[minmax(360px,1fr)_minmax(0,0.95fr)] items-center gap-[76px] max-lg:grid-cols-1">
          <img className="h-auto aspect-video w-full rounded-[16px] object-cover" src={IMAGES.scientistMicroscope} alt="Dexa research laboratory" />
          <div>
            <p className={`${kicker} text-[#17a9c5]`}>Research</p>
            <h2 className={`${heading} text-brand-500`}>Where discovery meets real-world healthcare.</h2>
            <p className={`${paragraph} mt-5`}>
              Our dedicated research arm, Dexa Laboratories of Biomolecular Sciences,
              drives natural-product and biomolecular science to develop new therapeutic
              solutions.
            </p>
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="up">
        <LayoutWrapper className="py-[76px]">
          <p className={kicker}>How we operate</p>
          <h2 className={`${heading} text-brand-500 max-w-[40%] max-md:max-w-full`}>From production floor to patient — every step held to standard.</h2>
          <div className="mt-10 grid grid-cols-[minmax(360px,0.95fr)_minmax(0,0.85fr)] gap-10 max-lg:grid-cols-1">
            <div>
              <img className="h-auto aspect-video w-full rounded-[16px] object-cover" src={IMAGES.scientist} alt="Dexa production facility" />
              <h3 className="mt-5 mb-2 text-heading-7 font-semibold font-manrope text-[#243548]">Production And Compliance</h3>
              <p className={paragraph}>Every facility operates under Good Manufacturing Practice, the international benchmark for pharmaceutical production.</p>
            </div>
            <div className="grid content-center gap-4">
              {operatingNotes.map((note) => (
                <article className="grid grid-cols-[92px_minmax(0,1fr)] gap-4 rounded-[16px] bg-[#f3f7fb] p-4 max-sm:grid-cols-1" key={note.title}>
                  <img className="h-20 w-20 rounded-[8px] object-cover max-sm:mx-auto" src={note.imageUrl} alt={note.title} />
                  <div>
                    <h3 className="m-0 mb-2 text-heading-7 font-semibold font-manrope text-[#243548]">{note.title}</h3>
                    <p className={paragraph}>{note.body}</p>
                  </div>
                </article>
              ))}
              <p className="rounded-[16px] bg-[#f3f7fb] p-4 text-[14px] font-normal leading-5 tracking-[0.15px] text-gray-captionGray">
                Availability and regulatory status differ by country. Details shown
                reflect approved public records.
              </p>
            </div>
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="up" className="bg-[#e8f4ff] py-[78px]">
        <LayoutWrapper>
          <p className={kicker}>Our companies</p>
          <h2 className={`${heading} text-navy-500 max-w-[50%] max-md:max-w-full`}>The group behind Dexa in Nigeria.</h2>
          <p className="mt-4 max-w-[560px] text-body-md text-gray-bodyText">
            Dexa Group comprises five companies, each specialising in distinct segments
            of pharmaceutical and health-product development.
          </p>
          <div className="mt-9 grid grid-cols-6 gap-6 max-lg:grid-cols-2 max-md:grid-cols-1">
            {companies.map((company, index) => (
              <div className={index < 2 ? "col-span-3 max-lg:col-span-1" : "col-span-2 max-lg:col-span-1"} key={company[0]}>
                <CompanyCard company={company} index={index} />
              </div>
            ))}
          </div>
        </LayoutWrapper>
      </section>

      <div className="bg-[#fff0f0]">
        <PageCta
          title="See what Dexa offers in Nigeria."
          body="From our product range to safety channels and direct contacts, everything you need is one click away."
        />
      </div>
      <SiteFooter />
    </div >
  );
}
