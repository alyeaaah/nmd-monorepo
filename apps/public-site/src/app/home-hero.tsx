import Link from "next/link";
import { BreakingNewsBanner } from "@/components/BreakingNewsBanner";
import { DiscoveryArticleLink } from "@/components/discovery/DiscoveryArticleLink";
import { ArrowRightOutlined } from "@ant-design/icons";
import { NewsCard, type NewsCardProps } from "@repo/ui/news-card";
import { ProductCard, type ProductCardProps } from "@repo/ui/product-card";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";

type HomeHeroProps = {
  products?: ProductCardProps[];
  showProducts?: boolean;
  productsUnavailable?: boolean;
  lead?: NewsCardProps | null;
  news?: NewsCardProps[];
  newsState: "ready" | "empty" | "error";
};

export function HomeHero({
  products = [],
  showProducts = false,
  productsUnavailable = false,
  lead = null,
  news = [],
  newsState,
}: HomeHeroProps) {
  return (
    <div className="bg-white">
      <BreakingNewsBanner />
      <section aria-labelledby="home-title" className="bg-[#061f35] text-white">
        <LayoutWrapper className={`grid gap-8 py-16 md:py-20 ${lead ? "md:grid-cols-[2fr_3fr] md:items-center" : ""}`}>
          <div>
            <p className="text-caption font-semibold uppercase tracking-widest text-white/70">NMDC Feed</p>
            <h1 id="home-title" className="m-0 text-heading-1 font-bold text-white">News and insights, in one place.</h1>
            <p className="mt-6 max-w-xl text-body-lg text-white/75">Discover the latest published stories and insights from NMDC Feed.</p>
            <Link className="ds-btn ds-btn-lg ds-btn-white mt-8 w-max" href="/news">Browse news <ArrowRightOutlined /></Link>
          </div>
          {lead && (
            <article aria-labelledby="lead-story-title" className="overflow-hidden rounded-2xl border border-white/20 bg-white text-navy-500 shadow-xl">
              {lead.imageUrl && <img src={lead.imageUrl} alt={lead.imageAlt?.trim() || ""} className="aspect-[16/8] w-full object-cover" />}
              <div className="p-6 sm:p-8">
                <p className="mb-3 text-caption font-semibold uppercase tracking-widest text-brand-500">Lead story · {lead.tag}</p>
                {lead.aiAssisted?<p className="m-0 mb-2 text-caption font-semibold text-navy-500">AI-assisted</p>:null}
                <h2 id="lead-story-title" className="m-0 text-heading-3 font-bold">
                  <DiscoveryArticleLink source="homepage_lead" className="text-navy-500 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4" href={lead.href ?? "/news"}>{lead.title}</DiscoveryArticleLink>
                </h2>
                <p className="mt-4 text-body-md text-gray-bodyText">{lead.excerpt}</p>
                <time className="mt-4 block text-caption text-gray-bodyText">{lead.date}</time>
              </div>
            </article>
          )}
        </LayoutWrapper>
      </section>

      <section id="news" aria-labelledby="latest-news-title">
        <LayoutWrapper className="py-16 md:py-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div><p className="text-caption uppercase text-gray-bodyText">News &amp; Insights</p><h2 id="latest-news-title" className="m-0 text-heading-3 font-semibold text-navy-500">Latest stories</h2></div>
            <Link className="inline-flex items-center gap-2 font-semibold text-brand-500" href="/news">All news <ArrowRightOutlined /></Link>
          </div>
          {newsState === "error" ? (
            <p role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-navy-500">News is temporarily unavailable. Please try again shortly.</p>
          ) : newsState === "empty" ? (
            <p role="status" className="rounded-2xl bg-navy-100 p-6 text-navy-500">There are no published stories available yet.</p>
          ) : news.length ? (
            <div className="grid gap-6 md:grid-cols-3">{news.map((item) => <NewsCard key={item.href ?? item.title} {...item} />)}</div>
          ) : (
            <p role="status" className="rounded-2xl bg-navy-100 p-6 text-navy-500">No other published stories are available yet.</p>
          )}
        </LayoutWrapper>
      </section>

      {showProducts && (productsUnavailable || products.length > 0) && <section id="products" aria-labelledby="published-products-title" className="bg-[#f4f8fb]">
        <LayoutWrapper className="py-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4"><h2 id="published-products-title" className="m-0 text-heading-3 font-semibold text-navy-500">Published products</h2><a className="font-semibold text-brand-500" href="/products">View catalog <ArrowRightOutlined /></a></div>
          {productsUnavailable ? <p role="status" className="rounded-xl bg-white p-4 text-navy-500">Product catalog temporarily unavailable. News remains available above.</p> : <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{products.map((product) => <ProductCard key={product.href ?? product.name} {...product} />)}</div>}
        </LayoutWrapper>
      </section>}

      <section id="about" aria-labelledby="about-title">
        <LayoutWrapper className="grid gap-6 py-16 md:grid-cols-2 md:items-center">
          <h2 id="about-title" className="m-0 text-heading-3 font-semibold text-navy-500">About NMDC Feed</h2>
          <div><p className="text-body-md text-gray-bodyText">A news portal for discovering published articles and relevant information. Our editorial dashboard helps authorized staff manage and update content.</p><Link className="mt-4 inline-flex items-center gap-2 font-semibold text-brand-500" href="/about">About the portal <ArrowRightOutlined /></Link></div>
        </LayoutWrapper>
      </section>
      <SiteFooter />
    </div>
  );
}
