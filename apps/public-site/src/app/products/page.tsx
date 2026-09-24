import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightOutlined, InfoCircleOutlined } from "@ant-design/icons";
import { PlaceholderImage } from "@repo/ui/placeholder-image";
import { ProductCard } from "@repo/ui/product-card";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { productHref, products } from "@/data/products";

export const metadata: Metadata = {
  title: "Products | Dexa Nigeria",
  description: "Explore medicines and health products supplied to the Nigerian market by Dexa."
};

const pageWidth = "mx-auto w-[min(calc(100%_-_56px),1180px)] max-[720px]:w-[min(calc(100%_-_40px),1180px)]";
const primaryPill = "ds-btn ds-btn-md ds-btn-primary max-[720px]:w-full";
const secondaryPill = "ds-btn ds-btn-md ds-btn-white max-[720px]:w-full";

const categories = ["All", "Branded Generic", "Integrative Modern Natural Medicine"];

export default function ProductsPage() {
  return (
    <div className="overflow-hidden bg-white">
      <section className="relative min-h-[515px] overflow-hidden bg-[#8f8a83] text-white">
        <div className="absolute inset-y-0 right-0 w-[58%] max-[900px]:w-full">
          <PlaceholderImage label="Product hero image placeholder" variant="hero" />
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(74,74,74,0.78)_0%,rgba(74,74,74,0.56)_42%,rgba(74,74,74,0.12)_100%)]" />
        <div className={`${pageWidth} relative z-[1] py-[82px] max-[720px]:py-16`}>
          <p className="m-0 mb-7 inline-flex items-center gap-4 text-[11px] font-black uppercase text-white/88 before:block before:h-px before:w-8 before:bg-white/80">
            Products in Nigeria
          </p>
          <h1 className="m-0 max-w-[660px] font-display text-[clamp(44px,6vw,70px)] font-extrabold leading-tight text-white">
            Medicines and health products available in Nigeria
          </h1>
          <p className="mt-7 max-w-[620px] text-[16px] font-semibold leading-relaxed text-white/86">
            Explore products supplied to the Nigerian market, with information presented
            responsibly and in accordance with approved local documentation.
          </p>
          <div className="mt-6 inline-flex max-w-[680px] items-start gap-3 bg-[#d7832d] px-5 py-4 text-[13px] font-semibold leading-normal text-white">
            <InfoCircleOutlined className="mt-0.5 shrink-0" />
            <span>
              Product information on this website is general and does not replace
              approved labelling or advice from a qualified healthcare professional.
            </span>
          </div>
          <div className="mt-8 flex flex-wrap gap-4 max-[720px]:grid">
            <Link className={primaryPill} href="#portfolio">
              Explore Our Product <ArrowRightOutlined />
            </Link>
            <Link className={secondaryPill} href="/contact">
              Product Safety Information
            </Link>
          </div>
        </div>
      </section>

      <section className={`${pageWidth} py-[48px] pb-[82px]`} id="portfolio">
        <p className="m-0 mb-3 text-[11px] font-black uppercase text-[#6e7d8e]">Published Portfolio</p>
        <h2 className="m-0 font-display text-[clamp(30px,4vw,42px)] font-extrabold leading-tight text-[#c8322b]">
          Our Product Category
        </h2>
        <div className="mt-5 flex flex-wrap gap-3">
          {categories.map((category, index) => (
            <button
              className={`min-h-10 rounded-full border px-4 text-[12px] font-black ${
                index === 0
                  ? "border-[#061f35] bg-[#061f35] text-white"
                  : "border-[#d9e2ea] bg-white text-[#52708d]"
              }`}
              key={category}
              type="button"
            >
              {category}
            </button>
          ))}
        </div>
        <p className="mt-7 max-w-[1120px] text-[15px] font-semibold leading-relaxed text-[#3f4c5b]">
          Only products released for the Nigerian market appear below. Each entry is a
          specific pack presentation, kept separate so the exact pack you hold remains
          identifiable.
        </p>
        <div className="mt-8 grid grid-cols-4 gap-5 max-[1080px]:grid-cols-2 max-[720px]:grid-cols-1">
          {products.map((product) => (
            <ProductCard
              category={product.category}
              form={product.form}
              href={productHref(product)}
              key={product.id}
              name={product.name}
            />
          ))}
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
