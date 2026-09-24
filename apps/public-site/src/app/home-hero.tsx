"use client";

import Link from "next/link";
import {
  ArrowRightOutlined,
  BankOutlined,
  ExperimentOutlined,
  FileSearchOutlined,
  MedicineBoxOutlined,
  SafetyCertificateOutlined
} from "@ant-design/icons";
import {
  NewsCard,
  PlaceholderImage,
  ProductCard,
  type NewsCardProps,
  type ProductCardProps
} from "@repo/ui";
import { InfoCard } from "@/components/landing/InfoCard";
import { newsArticles, newsHref } from "@/data/news";

const pageWidth = "mx-auto w-[min(calc(100%_-_56px),1180px)] max-[720px]:w-[min(calc(100%_-_40px),1180px)]";
const kicker = "m-0 mb-3 text-[11px] font-black uppercase tracking-normal text-[#8b9bb0]";
const h2 = "m-0 font-display text-[clamp(30px,4vw,43px)] font-extrabold leading-tight text-[#cc3b37]";
const bodyText = "mt-3.5 max-w-[600px] text-sm font-semibold leading-relaxed text-[#4e6075]";
const primaryPill = "ds-btn ds-btn-md ds-btn-primary max-[720px]:w-full";
const secondaryPill = "ds-btn ds-btn-md ds-btn-white max-[720px]:w-full";
const outlinePill = "ds-btn ds-btn-md ds-btn-outline max-[720px]:w-full";
const darkPill = "ds-btn ds-btn-md ds-btn-navy max-[720px]:w-full";

const infoCards = [
  {
    title: "Part Of Dexa Group",
    body: "Backed by an Indonesian pharmaceutical group with over 50 years of research and manufacturing expertise.",
    icon: <BankOutlined />
  },
  {
    title: "GMP-Certified Production",
    body: "Every product is manufactured under Good Manufacturing Practice standards before reaching Nigeria.",
    icon: <SafetyCertificateOutlined />
  },
  {
    title: "Research-Driven Portfolio",
    body: "Our formulations are developed through Dexa Group's research organization, including the DLBS laboratory.",
    icon: <ExperimentOutlined />
  },
  {
    title: "Verified Information Only",
    body: "All product and safety content on this site has been reviewed and approved for the Nigerian market.",
    icon: <FileSearchOutlined />
  }
];

const products: ProductCardProps[] = [
  { name: "Boska", category: "Branded Generic", form: "Tablet", href: "/products/1?name=boska" },
  { name: "Herbacough 100 ml", category: "Integrative Modern Natural Medicine", form: "Syrup", href: "/products/2?name=herbacough-100-ml" },
  { name: "Konos (1x4 Tablet)", category: "Branded Generic", form: "Tablet", href: "/products/4?name=konos-1x4-tablet" },
  { name: "Stimuno 100 ml", category: "Integrative Modern Natural Medicine", form: "Syrup", href: "/products/6?name=stimuno-100-ml" }
];

const safetyActions = [
  {
    title: "Side Effect Reporting",
    body: "Report a suspected adverse reaction to any Dexa product.",
    cta: "Report Now"
  },
  {
    title: "Product Quality Issue",
    body: "Flag suspected damage, defects, or counterfeit products.",
    cta: "Report Now"
  },
  {
    title: "Medical Information Request",
    body: "For healthcare professionals who need detailed product data.",
    cta: "Request Info"
  }
];

const newsItems: NewsCardProps[] = newsArticles.map((article) => ({
  tag: article.tag,
  date: article.date,
  title: article.title,
  excerpt: article.excerpt,
  href: newsHref(article)
}));

export function HomeHero() {
  return (
    <div className="overflow-hidden bg-[#f4f8fb] bg-[radial-gradient(circle_at_98%_22%,rgba(219,45,45,0.11),transparent_20%),radial-gradient(circle_at_0_48%,rgba(39,139,210,0.11),transparent_18%)]">
      <section className="relative grid min-h-[585px] grid-cols-[minmax(0,0.98fr)_minmax(420px,1.02fr)] items-stretch bg-[#dfe8eb] before:absolute before:inset-0 before:z-[1] before:bg-[linear-gradient(90deg,rgba(23,48,77,0.66),rgba(23,48,77,0.28)_48%,rgba(23,48,77,0))] max-[1080px]:grid-cols-1 max-[720px]:min-h-0" id="home">
        <div className="relative z-[2] max-w-[650px] self-center py-[70px] pr-0 pl-[max(40px,calc((100vw_-_1180px)/2))] text-white max-[1080px]:pr-8 max-[720px]:px-[22px] max-[720px]:py-[52px]">
          <p className={`${kicker} text-white/80`}>Dexa in Nigeria</p>
          <h1 className="m-0 font-display text-[clamp(44px,6.8vw,76px)] font-extrabold leading-none tracking-normal">
            Trusted medicines. Better healthcare for Nigeria.
          </h1>
          <p className="mt-6 max-w-[560px] text-base font-medium leading-relaxed text-white/85">
            We bring quality-assured medicines and health products from Dexa Group to
            patients, healthcare professionals, and pharmacies across Nigeria.
          </p>
          <div className="mt-[30px] flex flex-wrap gap-3.5 max-[720px]:grid">
            <Link className={primaryPill} href="#products">
              View Our Products <ArrowRightOutlined />
            </Link>
            <Link className={secondaryPill} href="#about">
              About Us
            </Link>
          </div>
        </div>
        <PlaceholderImage label="Hero image placeholder" variant="hero" />
      </section>

      <section className={`${pageWidth} grid grid-cols-4 gap-4 py-[34px] pb-[74px] max-[1080px]:grid-cols-2 max-[720px]:grid-cols-1`} aria-label="Company assurances">
        {infoCards.map((card) => (
          <InfoCard key={card.title} {...card} />
        ))}
      </section>

      <section className={`${pageWidth} pt-2 pb-[104px] max-[720px]:pb-[74px]`} id="products">
        <div className="mb-[34px] flex items-end justify-between gap-8 max-[720px]:flex-col max-[720px]:items-start">
          <div>
            <p className={kicker}>Products</p>
            <h2 className={h2}>Our portfolio in Nigeria</h2>
            <p className={bodyText}>
              A curated range of Dexa Group medicines and health products, available
              through authorized channels across the country.
            </p>
          </div>
          <a className="inline-flex items-center gap-2 whitespace-nowrap text-[13px] font-black text-[#c8322b]" href="/products">
            All Products <ArrowRightOutlined />
          </a>
        </div>
        <div className="grid grid-cols-4 gap-[18px] max-[1080px]:grid-cols-2 max-[720px]:grid-cols-1">
          {products.map((product) => (
            <ProductCard key={product.name} {...product} />
          ))}
        </div>
      </section>

      <section className={`${pageWidth} grid grid-cols-[minmax(0,0.88fr)_minmax(340px,1fr)] items-center gap-[72px] py-[42px] pb-24 max-[1080px]:grid-cols-1 max-[720px]:gap-[30px] max-[720px]:pb-[68px]`} id="quality">
        <div className="max-w-[520px]">
          <p className={kicker}>Science & Quality</p>
          <h2 className={h2}>Research and quality you can verify</h2>
          <p className={bodyText}>
            Every product we distribute undergoes documented quality control,
            batch-level testing, and formal release, all within Dexa Group's
            GMP-certified facilities before export.
          </p>
          <a className={`${outlinePill} mt-6`} href="/science-quality">
            How We Assure Quality
          </a>
        </div>
        <PlaceholderImage label="Laboratory image placeholder" />
      </section>

      <section className={`${pageWidth} grid grid-cols-[minmax(340px,1fr)_minmax(0,0.9fr)] items-center gap-[72px] py-[42px] pb-24 max-[1080px]:grid-cols-1 max-[720px]:gap-[30px] max-[720px]:pb-[68px]`} id="impact">
        <div className="max-[720px]:order-2">
          <PlaceholderImage label="Healthcare consultation image placeholder" />
        </div>
        <div className="max-w-[520px]">
          <p className={kicker}>Our Impact</p>
          <h2 className={h2}>What we stand for in Nigeria</h2>
          <p className={bodyText}>
            We hold ourselves to clear principles: accessible medicines, informed
            healthcare professionals, proactive safety culture, and transparent
            communication.
          </p>
          <a className={`${outlinePill} mt-6`} href="/our-impact">
            See Our Commitments
          </a>
        </div>
      </section>

      <section className="mt-2.5 bg-[linear-gradient(110deg,rgba(200,50,43,0.92),rgba(44,19,36,0.98))] text-white" id="safety">
        <div className={`${pageWidth} py-[70px]`}>
          <p className={`${kicker} text-white/80`}>Safety</p>
          <h2 className="m-0 font-display text-[clamp(30px,4vw,43px)] font-extrabold leading-tight text-white">
            Report a concern or request information
          </h2>
          <p className="mt-3.5 max-w-[600px] text-sm font-semibold leading-relaxed text-white">
            Experiencing a side effect, spotted a product issue, or need medical data?
            Use the channels below.
          </p>
          <div className="mt-9 grid grid-cols-3 gap-[18px] max-[720px]:grid-cols-1">
            {safetyActions.map((item) => (
              <article className="min-h-[150px] rounded-xl bg-white p-[22px] text-[#15314e]" key={item.title}>
                <MedicineBoxOutlined className="text-xl text-[#c8322b]" />
                <h3 className="m-0 mt-[22px] text-[15px] font-black leading-tight text-[#15314e]">{item.title}</h3>
                <p className="mt-2 mb-3.5 text-xs leading-normal text-[#617186]">{item.body}</p>
                <a className="inline-flex items-center gap-2 text-xs font-black text-[#c8322b]" href="/contact">
                  {item.cta} <ArrowRightOutlined />
                </a>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className={`${pageWidth} pt-2 pb-[104px] max-[720px]:pb-[74px]`} id="news">
        <div className="mb-[34px] flex items-end justify-between gap-8 max-[720px]:flex-col max-[720px]:items-start">
          <div>
            <p className={kicker}>News & Insights</p>
            <h2 className={h2}>Latest from Dexa in Nigeria</h2>
            <p className={bodyText}>
              Announcements, health insights, and updates, all reviewed and verified
              for the Nigerian market.
            </p>
          </div>
          <a className="inline-flex items-center gap-2 whitespace-nowrap text-[13px] font-black text-[#c8322b]" href="/news">
            All Updates <ArrowRightOutlined />
          </a>
        </div>
        <div className="grid grid-cols-3 gap-[22px] max-[720px]:grid-cols-1">
          {newsItems.map((item) => (
            <NewsCard key={item.title} {...item} />
          ))}
        </div>
      </section>

      <section className={`${pageWidth} grid grid-cols-[minmax(0,1.1fr)_minmax(300px,0.9fr)] items-center gap-20 py-[78px] max-[1080px]:grid-cols-1`} id="about">
        <div>
          <p className={kicker}>Part Of Dexa Group</p>
          <h2 className="m-0 font-display text-[clamp(30px,4vw,43px)] font-extrabold leading-tight text-[#15314e]">
            Five decades of pharmaceutical expertise. One mission.
          </h2>
          <p className={bodyText}>
            Our work in Nigeria is powered by Dexa Group's research, development,
            manufacturing, and quality systems, built over more than 50 years since
            our founding in Indonesia in 1969.
          </p>
        </div>
        <dl className="m-0">
          <div>
            <dt className="text-[11px] font-black uppercase text-[#55708c]">Established</dt>
            <dd className="mt-2 mb-7 border-b border-[#15314e52] pb-6 text-[15px] font-extrabold text-[#15314e]">Indonesia, 1969</dd>
          </div>
          <div>
            <dt className="text-[11px] font-black uppercase text-[#55708c]">Scope</dt>
            <dd className="mt-2 mb-7 border-b border-[#15314e52] pb-6 text-[15px] font-extrabold text-[#15314e]">Research, manufacturing, and global distribution</dd>
          </div>
          <a className={darkPill} href="#about">
            Learn About Dexa Group <ArrowRightOutlined />
          </a>
        </dl>
      </section>

      <section className={`${pageWidth} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-12 border-t border-[#c8322b33] py-[62px] max-[1080px]:grid-cols-1`} id="contact">
        <div>
          <h2 className={h2}>Need product details or want to get in touch?</h2>
          <p className={bodyText}>
            Browse our product range, explore our quality standards, or contact the
            right team directly.
          </p>
        </div>
        <div className="flex max-w-[430px] flex-wrap justify-end gap-3.5 max-[1080px]:justify-start max-[720px]:grid">
          <a className={primaryPill} href="#products">
            View Products <ArrowRightOutlined />
          </a>
          <a className={outlinePill} href="/contact">
            Get In Touch
          </a>
          <a className="inline-flex basis-full items-center justify-end gap-2 text-xs font-black text-[#c8322b] max-[1080px]:justify-start" href="#safety">
            Report A Safety Concern <ArrowRightOutlined />
          </a>
        </div>
      </section>
    </div>
  );
}
