import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightOutlined, InfoCircleOutlined } from "@ant-design/icons";
import { PlaceholderImage } from "@repo/ui/placeholder-image";
import { ProductCard } from "@repo/ui/product-card";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { productHref, products } from "@/data/products";
import { IMAGES } from "@/utils/constants";

export const metadata: Metadata = {
  title: "Products | Dexa Nigeria",
  description: "Explore medicines and health products supplied to the Nigerian market by Dexa."
};

const primaryPill = "ds-btn ds-btn-md ds-btn-primary max-[720px]:w-full";
const secondaryPill = "ds-btn ds-btn-md ds-btn-white max-[720px]:w-full";

const categories = ["All", "Branded Generic", "Integrative Modern Natural Medicine"];

export default function ProductsPage() {
  return (
    <div className="overflow-hidden bg-white">
      <section className="relative min-h-[515px] overflow-hidden bg-[#8f8a83] text-white">
        <div className="absolute top-0 left-0 w-full">
          <img src={IMAGES.productHero} alt="Product hero image" className="w-full h-full object-cover" />
        </div>
        <LayoutWrapper>
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(74,74,74,0.78)_0%,rgba(74,74,74,0.56)_42%,rgba(74,74,74,0.12)_100%)]" />
          <div className="relative z-[1] py-[82px] max-[720px]:py-16 w-[60%] max-md:w-full">
            <p className=" m-0 mb-7 inline-flex items-center text-caption font-medium uppercase tracking-[0.4px] before:block before:h-px before:w-8 before:bg-white/80 before:mr-2">
              Products in Nigeria
            </p>
            <h1 className="m-0 text-heading-1 font-bold text-white">
              Medicines and health products available in Nigeria
            </h1>
            <p className="mt-7 text-body-md">
              Explore products supplied to the Nigerian market, with information presented
              responsibly and in accordance with approved local documentation.
            </p>
            <div className="mt-6 w-[80%] max-md:w-full bg-[linear-gradient(90deg,rgba(255,121,3,0.36)_0%,rgba(255,121,3,0)_103.49%)] inline-flex items-start gap-3 px-5 py-4 text-body-sm text-white">
              <InfoCircleOutlined className="mt-0.5 shrink-0" />
              <span>
                Product information on this website is general and does not replace
                approved labelling or advice from a qualified healthcare professional.
              </span>
            </div>
            <div className="mt-8 flex flex-1wrap gap-4 max-[720px]:grid !font-semibold">
              <Link className={primaryPill + " !font-semibold"} href="#portfolio">
                Explore Our Product <ArrowRightOutlined />
              </Link>
              <Link className={secondaryPill + " !font-semibold"} href="/contact">
                Product Safety Information
              </Link>
            </div>
          </div>
        </LayoutWrapper>
      </section>

      <section id="portfolio">
        <LayoutWrapper>
          <div className="py-[48px] pb-[82px]">
            <p className="m-0 mb-3 text-caption font-medium tracking-[0.4px] text-gray-darkCharcoal uppercase">Published Portfolio</p>
            <h2 className="m-0 text-heading-3 font-semibold text-brand-500">
              Our Product Category
            </h2>
            <div className="mt-5 flex flex-wrap gap-3">
              {categories.map((category, index) => (
                <button
                  className={`min-h-10 rounded-full border px-4 text-[13.5px] font-inter font-medium ${index === 0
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
            <p className="mt-7 text-body-lg text-gray-bodyText">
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
          </div>
        </LayoutWrapper>
      </section>

      <SiteFooter />
    </div>
  );
}
