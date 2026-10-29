import {
  ArrowRightOutlined,
  BankOutlined,
  ExperimentOutlined,
  FileSearchOutlined,
  MedicineBoxOutlined,
  SafetyCertificateOutlined
} from "@ant-design/icons";
import Image from "next/image";
import { NewsCard, type NewsCardProps } from "@repo/ui/news-card";
import { PlaceholderImage } from "@repo/ui/placeholder-image";
import { ProductCard, type ProductCardProps } from "@repo/ui/product-card";
import { InfoCard } from "@/components/landing/InfoCard";
import { newsArticles, newsHref } from "@/data/news";
import LayoutWrapper from "@/components/LayoutWrapper";
import { Button } from "@/components/Button";
import { IMAGES } from "@/utils/constants";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { PageCta } from "@/components/landing/PageCta";

const kicker = "m-0 mb-3 text-body-xs font-medium uppercase tracking-normal text-gray-darkCharcoal";
const h2 = "text-heading-3 font-semibold text-brand-500 mt-2";
const bodyText = "text-body-md text-gray-bodyText mt-4";
const primaryPill = "ds-btn ds-btn-md ds-btn-primary max-md:w-full";
const secondaryPill = "ds-btn ds-btn-md ds-btn-white max-md:w-full";
const outlinePill = "ds-btn ds-btn-md ds-btn-outline max-md:w-full";
const darkPill = "ds-btn ds-btn-md ds-btn-navy max-md:w-full";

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

const fallbackProducts: ProductCardProps[] = [
  { name: "Boska", category: "Branded Generic", form: "Tablet", href: "/products/1?name=boska" },
  { name: "Herbacough 100 ml", category: "Integrative Modern Natural Medicine", form: "Syrup", href: "/products/2?name=herbacough-100-ml" },
  { name: "Konos (1x4 Tablet)", category: "Branded Generic", form: "Tablet", href: "/products/4?name=konos-1x4-tablet" },
  { name: "Stimuno 100 ml", category: "Integrative Modern Natural Medicine", form: "Syrup", href: "/products/6?name=stimuno-100-ml" }
];

const safetyActions = [
  {
    title: "Side Effect Reporting",
    body: "Report a suspected adverse reaction to any Dexa product.",
    href: "/safety/side-effect",
    cta: "Report Now"
  },
  {
    title: "Product Quality Issue",
    body: "Flag suspected damage, defects, or counterfeit products.",
    href: "/safety/quality-issue",
    cta: "Report Now"
  },
  {
    title: "Medical Information Request",
    body: "For healthcare professionals who need detailed product data.",
    href: "/safety/medical-information",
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

type HomeHeroProps = {
  products?: ProductCardProps[];
  news?: NewsCardProps[];
};

export function HomeHero({
  products = fallbackProducts,
  news = newsItems,
}: HomeHeroProps) {
  return (
    <div className="overflow-hidden bg-white relative">
      <div className="absolute top-[22%] rounded-full right-0 w-56 h-56 bg-brand-300 blur-[314px]"></div>
      <div className="absolute top-[33%] rounded-full left-0 w-56 h-56 bg-navy-300 blur-[314px]"></div>
      <section className="relative min-h-[720px] overflow-hidden bg-[#dfe8eb]
        before:absolute before:inset-0 before:z-[1] before:bg-[linear-gradient(90deg,rgba(14,25,30,0.58),rgba(14,25,30,0.34)_43%,rgba(14,25,30,0.08)_66%,rgba(14,25,30,0))]
        after:absolute after:inset-y-0 after:left-0 after:z-[1] after:w-[66%] after:bg-white/10 after:backdrop-blur-[9px] after:[mask-image:linear-gradient(90deg,#000_0%,#000_72%,transparent_100%)]
        lg:min-h-[820px] 2xl:min-h-[930px] max-lg:min-h-[680px] max-md:min-h-[680px] max-md:after:w-full max-md:before:bg-[linear-gradient(90deg,rgba(14,25,30,0.66),rgba(14,25,30,0.36))]" id="home">
        {/* LCP element: preloaded, served by Cloudinary as AVIF/WebP at the
            viewport width (see src/lib/cloudinaryLoader.ts). */}
        <Image
          className="object-cover object-center"
          src={IMAGES.homeHero}
          alt="Illustration of a pharmacist handing a box of medicine to a patient"
          fill
          priority
          sizes="100vw"
        />
        <LayoutWrapper className="relative z-[2] flex min-h-[720px] items-center py-[110px] text-white max-md:items-start">
          <div className="max-w-[60%] max-md:w-full max-md:max-w-full" data-motion="right">
            <p className="m-0 mb-[46px] flex items-center gap-[18px] align-middle font-sans text-[12px] font-medium uppercase leading-[16px] tracking-[0.4px] text-white/85 before:block before:h-1 before:w-[46px] before:bg-white before:content-[''] max-md:mb-8 max-md:before:w-9">
              Dexa in Nigeria
            </p>
            <div className="max-w-[760px]">
              <h1 className="m-0 font-display text-[36px] leading-[40px] font-bold tracking-normal sm:text-[38px] sm:leading-[46px] lg:!text-[64px] lg:leading-[76px]">
                Trusted medicines. Better healthcare for Nigeria.
              </h1>
            </div>
            <p className="mt-[48px] max-w-[990px] align-middle font-sans text-[18px] font-normal leading-[29.25px] tracking-normal text-white/80 max-lg:max-w-[720px] max-md:mt-8">
              We bring quality-assured medicines and health products from Dexa Group to
              patients, healthcare professionals, and pharmacies across Nigeria.
            </p>
            <div className="mt-[54px] flex flex-wrap gap-[22px] max-md:mt-9 max-md:grid">
              <Button className="max-md:w-full" href="#products" size="xl">
                View Our Products <ArrowRightOutlined />
              </Button>
              <Button className="max-md:w-full" href="#about" size="xl" variant="white">
                About Us
              </Button>
            </div>
          </div>
        </LayoutWrapper>
      </section>

      <section aria-label="Company assurances" className="bg-white pt-10">
        <LayoutWrapper className="grid grid-cols-4 gap-8 md:gap-4 py-[34px] pb-[74px] max-lg:grid-cols-2 max-md:grid-cols-1">
          {infoCards.map((card) => (
            <InfoCard key={card.title} {...card} />
          ))}
        </LayoutWrapper>
      </section>

      <section id="products" className="bg-white">
        <LayoutWrapper className="pt-2 pb-[104px] max-md:pb-[74px]">
          <div className="mb-[34px] flex items-end justify-between gap-8 max-md:flex-col max-md:items-start">
            <div className="max-w-[50%] max-md:max-w-full">
              <p className={kicker}>Products</p>
              <h2 className={h2}>Our portfolio in Nigeria</h2>
              <p className={bodyText}>
                A curated range of Dexa Group medicines and health products, available
                through authorized channels across the country.
              </p>
            </div>
            <a className="inline-flex items-center gap-2 whitespace-nowrap text-body-md font-medium text-brand-500 hover:text-brand-600" href="/products">
              All Products <ArrowRightOutlined />
            </a>
          </div>
          <div className="grid grid-cols-4 gap-[18px] max-lg:grid-cols-2 max-md:grid-cols-1">
            {products.map((product) => (
              <ProductCard key={product.name} {...product} />
            ))}
          </div>
        </LayoutWrapper>
      </section>

      <section id="quality">
        <LayoutWrapper className="grid grid-cols-[minmax(0,0.88fr)_minmax(340px,1fr)] items-center gap-[72px] py-[42px] pb-24 max-lg:grid-cols-1 max-md:gap-[30px] max-md:pb-[68px]">
          <div className="max-w-[520px]" data-motion="right" data-motion-delay="5s">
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
          <img src={IMAGES.scientistMicroscope} alt="Scientist checking product quality with a microscope" className="rounded-3xl overflow-hidden" data-motion="right" data-motion-delay="5s" />
        </LayoutWrapper>
      </section>

      <section id="impact">
        <LayoutWrapper className="grid grid-cols-[minmax(340px,1fr)_minmax(0,0.9fr)] items-center gap-[72px] py-[42px] pb-24 max-lg:grid-cols-1 max-md:gap-[30px] max-md:pb-[68px]">
          <div className="max-md:order-2" data-motion="right" data-motion-delay="5s" >
            <img src={IMAGES.doctorPatient} alt="Doctor explaining a medicine to a patient" className="rounded-3xl overflow-hidden" />

          </div>
          <div className="max-w-[520px]" data-motion="right" data-motion-delay="5s" >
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
        </LayoutWrapper>
      </section>

      <section className="mt-2.5 bg-[linear-gradient(110deg,rgba(200,50,43,0.92),rgba(44,19,36,0.98))] text-white relative" id="safety">
        <img src={IMAGES.sirine} alt="" aria-hidden="true" className="absolute top-0 right-0 w-fit h-full object-cover " />
        <LayoutWrapper className="py-[70px]" data-motion="left">
          <p className={`${kicker} !text-white/80`}>Safety</p>
          <h2 className={`${h2} !text-white`}>
            Report a concern or request information
          </h2>
          <p className={`${bodyText} !text-white/80 max-w-[50%] max-md:max-w-full`}>
            Experiencing a side effect, spotted a product issue, or need medical data?
            Use the channels below.
          </p>
          <div className="mt-9 grid grid-cols-3 gap-[18px] max-md:grid-cols-1">
            {safetyActions.map((item) => (
              <article className="min-h-[150px] rounded-xl bg-white p-[25px] text-[#15314e] flex flex-col relative" key={item.title}>
                <MedicineBoxOutlined className="text-xl text-[#c8322b]" />
                <h3 className="text-heading-7 mt-2">{item.title}</h3>
                <p className="my-2 text-body-sm text-gray-captionGray h-full">{item.body}</p>
                <a className="inline-flex items-center gap-2 text-heading-7 text-brand-500 !text-[16px] font-[raleway]" href={item.href}>
                  {item.cta} <ArrowRightOutlined />
                </a>
              </article>
            ))}
          </div>
        </LayoutWrapper>
      </section>

      <section id="news">
        <LayoutWrapper className="pt-16 pb-[104px] max-md:pb-[74px]">
          <div className="mb-[16px] flex items-end justify-between gap-8 max-md:flex-col max-md:items-start" data-motion="left">
            <div>
              <p className={kicker}>News & Insights</p>
              <h2 className={h2}>Latest from Dexa in Nigeria</h2>
              <p className={bodyText}>
                Announcements, health insights, and updates, all reviewed and verified
                for the Nigerian market.
              </p>
            </div>
            <a className="inline-flex items-center gap-2 whitespace-nowrap text-body-md font-medium text-brand-500 hover:text-brand-600" href="/news">
              All Updates <ArrowRightOutlined />
            </a>
          </div>
          <div className="grid grid-cols-3 gap-[22px] max-md:grid-cols-1">
            {news.map((item) => (
              <NewsCard key={item.title} {...item} />
            ))}
          </div>
        </LayoutWrapper>
      </section>

      <section id="about" className="bg-navy-100">
        <LayoutWrapper className="grid grid-cols-[minmax(0,1.1fr)_minmax(300px,0.9fr)] items-center gap-20 py-[78px] max-lg:grid-cols-1">
          <div data-motion="left">
            <p className={kicker}>Part Of Dexa Group</p>
            <h2 className="text-heading-3 font-semibold ">
              Five decades of pharmaceutical expertise. One mission.
            </h2>
            <p className={`${bodyText} text-gray-darkCharcoal`}>
              Our work in Nigeria is powered by Dexa Group's research, development,
              manufacturing, and quality systems, built over more than 50 years since
              our founding in Indonesia in 1969.
            </p>
          </div>
          <dl className="m-0" data-motion="right">
            <div>
              <dt className="text-[11px] uppercase text-navy-500 font-bold tracking-[1.84px] font-[raleway]">Established</dt>
              <dd className="mt-2 mb-6 border-b border-navy-500 pb-6 text-body-md font-[inter]">Indonesia, 1969</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase text-navy-500 font-bold tracking-[1.84px] font-[raleway]">Scope</dt>
              <dd className="mt-2 pb-6 text-body-md font-[inter]">Research, manufacturing, and global distribution</dd>
            </div>
            <a className={darkPill} href="#about">
              Learn About Dexa Group <ArrowRightOutlined />
            </a>
          </dl>
        </LayoutWrapper>
      </section>
      <PageCta
        title="Need product details or want to get in touch?"
        body="Browse our product range, explore our quality standards, or contact the right team directly."
      />
      <SiteFooter />
    </div>
  );
}
