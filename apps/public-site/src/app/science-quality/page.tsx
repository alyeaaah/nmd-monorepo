import type { Metadata } from "next";
import {
  ArrowRightOutlined,
  BankOutlined,
  ExperimentOutlined,
  FileProtectOutlined,
  SafetyCertificateOutlined
} from "@ant-design/icons";
import { PlaceholderImage } from "@repo/ui/placeholder-image";
import LayoutWrapper from "@/components/LayoutWrapper";
import { DriftingEllipse } from "@/components/landing/DriftingEllipse";
import { ExternalProducts } from "@/components/landing/ExternalProducts";
import { PageCta } from "@/components/landing/PageCta";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { getPublicProductCategories, getPublicProductsPage } from "@/lib/publicApi";
import { IMAGES } from "@/utils/constants";

export const metadata: Metadata = {
  title: "Science & Quality | Dexa Nigeria",
  description: "The research, standards, and quality process behind Dexa products in Nigeria."
};

const timeline = ["Discovery", "Development", "Production", "Quality checks", "Ongoing monitoring"];

const disciplines = [
  {
    title: "In-House Research",
    body: "Formulations originate from Dexa Group's own research organisation, including DLBS, our biomolecular and natural-product sciences laboratory.",
    icon: <ExperimentOutlined />
  },
  {
    title: "GMP-Certified Manufacturing",
    body: "Every product is manufactured under Good Manufacturing Practice, the international benchmark for pharmaceutical production.",
    icon: <BankOutlined />
  },
  {
    title: "Batch-Level Quality Control",
    body: "No batch leaves the facility without passing documented quality checks and formal release procedures.",
    icon: <FileProtectOutlined />
  },
  {
    title: "Regulatory Clearance",
    body: "Products entering Nigeria meet all applicable registration and import requirements before reaching the market.",
    icon: <SafetyCertificateOutlined />
  }
];

const processSteps = [
  {
    title: "Research and formulation",
    body: "Scientists develop and refine formulations within Dexa Group's research organisation before clinical validation."
  },
  {
    title: "GMP production",
    body: "Approved formulations move into manufacturing under strict Good Manufacturing Practice protocols."
  },
  {
    title: "Quality verification and release",
    body: "Each batch undergoes independent quality testing. Only cleared batches proceed to distribution."
  },
  {
    title: "Registration, import, and delivery",
    body: "Products complete Nigeria's registration and import process before entering authorized distribution channels."
  }
];

const kicker = "m-0 mb-3 inline-flex items-center text-body-xs font-medium uppercase tracking-normal text-white before:block before:h-px before:w-8 before:bg-white/80 before:mr-2";
// const h1 = "m-0 font-display text-[clamp(42px,5vw,64px)] font-extrabold leading-tight text-white";
const h1 = "text-heading-2 font-bold text-white";
const h2 = "text-heading-3 font-semibold text-brand-500";

const paragraph = "text-body-md text-gray-darkCharcoal";
const primaryPill = "ds-btn ds-btn-md ds-btn-primary max-md:w-full";
const secondaryPill = "ds-btn ds-btn-md ds-btn-white max-md:w-full";

const EXTERNAL_PRODUCT_TYPE = "external";

// The section is supplementary: if the API is down the rest of the page still renders.
async function loadExternalProducts() {
  try {
    const [products, categories] = await Promise.all([
      getPublicProductsPage({ page: 1, pageSize: 100, type: EXTERNAL_PRODUCT_TYPE }),
      getPublicProductCategories({ type: EXTERNAL_PRODUCT_TYPE }),
    ]);
    return { products: products.data, categories: categories.data };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        message: "external products unavailable",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return null;
  }
}

export default async function ScienceQualityPage() {
  const externalProducts = await loadExternalProducts();

  return (
    <div className="overflow-hidden bg-[#f4f8fb]">
      <section data-motion="up" className="bg-[#061f35] bg-[radial-gradient(circle_at_18%_20%,rgba(31,73,103,0.42),transparent_28%)] text-white">
        <LayoutWrapper className="grid grid-cols-[minmax(0,1.1fr)_minmax(360px,0.9fr)] gap-9 pt-[120px] pb-[76px] max-lg:grid-cols-1 max-md:gap-9 max-md:py-[62px]">
          <div>
            <p data-motion="up" className={`${kicker} text-white/80`}>Science & Quality</p>
            <h1 data-motion="up" className={h1}>The science and standards behind every product.</h1>
          </div>
          <div className="flex flex-col justify-between">
            <p data-motion="up" className="m-0 text-body-md text-white/70">
              Every medicine we bring to Nigeria is shaped by Dexa Group's research,
              manufactured to international standards, and released only after rigorous
              quality checks.
            </p>
            <div data-motion="up" className="flex flex-wrap gap-4 max-md:grid">
              <a className={primaryPill} href="#process">
                See How It Works <ArrowRightOutlined />
              </a>
              <a className={secondaryPill} href="/#safety">
                Safety Reporting
              </a>
            </div>
          </div>
          <div data-motion="up" data-timeline className="relative col-span-full mt-[38px] grid grid-cols-5 gap-0 max-lg:grid-cols-3 max-lg:gap-y-7 max-md:grid-cols-1">
            <span
              data-timeline-progress
              className="absolute left-0 top-[9px] h-1 w-full origin-left bg-[linear-gradient(90deg,#11a8c7,rgba(17,168,199,0.24))] max-md:hidden"
            />
            {timeline.map((item, index) => (
              <div
                data-timeline-step
                className="relative grid gap-2.5 pt-[34px] text-white/75 grayscale motion-reduce:grayscale-0"
                key={item}
              >
                <span className={`absolute left-0 top-1 h-3.5 w-3.5 rounded-full ${index === timeline.length - 1 ? "bg-[#16a285]" : "bg-[#12b3d4]"}`} />
                <small className="text-[11px] font-inter font-semibold uppercase text-white/45 tracking-[1.76px]">Step {index + 1}</small>
                <strong className="text-[14.5px] font-inter font-semibold">{item}</strong>
              </div>
            ))}
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="up">
        <LayoutWrapper className="py-16">
          <div className="border-b border-[#15314e1f] pb-[34px]">
            <p className={`${kicker} !text-gray-darkCharcoal before:!hidden`}>What underpins our products</p>
            <h2 className={h2}>Four disciplines. One standard.</h2>
          </div>
          <div className="grid grid-cols-4 gap-6 pt-[34px] max-lg:grid-cols-2 max-md:grid-cols-1">
            {disciplines.map((item) => (
              <article className="min-h-[204px] rounded-[18px] border border-[#15314e1c] bg-white/85 p-7 shadow-[0_16px_38px_rgba(21,49,78,0.05)]" key={item.title}>
                <div className="grid h-[42px] w-[42px] place-items-center rounded-full bg-[#edf4f7] text-xl text-[#607386]">{item.icon}</div>
                <h3 className="text-heading-7 font-bold mt-3">{item.title}</h3>
                <p className="text-body-sm text-gray-captionGray mt-3">{item.body}</p>
              </article>
            ))}
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="up" className="relative isolate overflow-hidden">
        <img
          src={IMAGES.wave}
          alt=""
          aria-hidden="true"
          className="pointer-events-none blur-[4px] absolute inset-0 -z-10 h-full w-full object-contain"
        />
        <LayoutWrapper className="relative flex min-h-[340px] items-center justify-center py-20 max-md:min-h-[220px] max-md:py-12">
          {/* The wrappers hold the position; the images float inside them so the
              animation's transform doesn't override the positioning translate. */}
          <div className="pointer-events-none absolute left-[8%] top-1/2 w-[240px] -translate-y-[55%] max-lg:left-0 max-lg:w-[180px] max-md:-left-6 max-md:top-2 max-md:w-[120px] max-md:translate-y-0">
            <img
              src={IMAGES.pillGreen}
              alt=""
              aria-hidden="true"
              className="w-full blur-[1px]  animate-float opacity-80 motion-reduce:animate-none"
            />
          </div>
          <h2 className="relative text-center text-heading-2 font-bold text-navy-500 max-lg:text-heading-3 max-lg:font-bold max-md:text-heading-5 max-md:font-bold">
            Dexa #TheReflectionofQuality
          </h2>
          <div className="pointer-events-none absolute right-[6%] top-1/2 w-[260px] -translate-y-[40%] max-lg:right-0 max-lg:w-[190px] max-md:-right-6 max-md:bottom-0 max-md:top-auto max-md:w-[130px] max-md:translate-y-0">
            <img
              src={IMAGES.pillRed}
              alt=""
              aria-hidden="true"
              className="w-full animate-float opacity-80 blur-[2px] [animation-delay:-2s] motion-reduce:animate-none"
            />
          </div>
        </LayoutWrapper>
      </section>

      {externalProducts && externalProducts.products.length > 0 ? (
        <section data-motion="up" id="external-products">
          <LayoutWrapper className="pb-16">
            <p className={`${kicker} !text-gray-darkCharcoal before:!hidden`}>High quality</p>
            <h2 className={h2}>Dexa&apos;s Product with High Quality Standards</h2>
            <ExternalProducts
              categories={externalProducts.categories}
              products={externalProducts.products}
            />
          </LayoutWrapper>
        </section>
      ) : null}

      <section data-motion="right">
        <LayoutWrapper className="grid grid-cols-[minmax(360px,1fr)_minmax(0,1fr)] items-center gap-[70px] py-[72px] pb-24 max-lg:grid-cols-1">
          <img src={IMAGES.scientist} alt="Scientist working in a pharmaceutical laboratory" className="rounded-3xl" />
          <div>
            <p className={`${kicker} !text-gray-darkCharcoal before:!hidden`}>Our research arm</p>
            <h2 className={h2}>Where biomolecular science meets pharmaceutical innovation.</h2>
            <p className={`${paragraph} mt-5`}>
              Dexa Laboratories of Biomolecular Sciences leads our natural-product and
              biomolecular research, translating discovery into therapy.
            </p>
            <p className={`${paragraph} mt-5`}>
              With GMP-certified production and established export channels, these
              innovations reach patients across multiple international markets, including
              Nigeria.
            </p>
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="up" id="process" className="relative isolate overflow-hidden bg-[#071A2B]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,currentColor_1px,transparent_1px),linear-gradient(to_bottom,currentColor_1px,transparent_1px)] bg-[size:60px_60px] text-white/10"
        />
        <DriftingEllipse />
        <LayoutWrapper className="relative py-[88px] ">
          <div className="border-b border-[#15314e1f] pb-[34px]">
            <p className={`${kicker} !text-white before:!hidden`}>From lab to patient</p>
            <h2 className={`${h2} !text-white`}>How a product reaches Nigeria</h2>
          </div>
          <div className="grid grid-cols-4 gap-6 pt-[34px] max-lg:grid-cols-2 max-md:grid-cols-1">
            {processSteps.map((step, index) => (
              <article className="min-h-[204px] rounded-[18px] border border-[#15314e1c] bg-white/85 p-7 shadow-[0_16px_38px_rgba(21,49,78,0.05)]" key={step.title}>
                <span className="font-manrope font-semibold text-[13px] text-[#008D9C]">Step {index + 1}</span>
                <h3 className="font-manrope font-semibold text-[16px] text-[#0B1726] leading-[18px] py-2">{step.title}</h3>
                <p className={` !text-gray-captionGray !text-body-sm`}>{step.body}</p>
              </article>
            ))}
          </div>
        </LayoutWrapper>
      </section>
      <div className="bg-[#fff0f0]">
        <PageCta
          title="Quality you can trace, standards you can trust."
          body="Explore our full product portfolio or reach out for medical and safety information."
        />
      </div>
      <SiteFooter />
    </div>
  );
}
