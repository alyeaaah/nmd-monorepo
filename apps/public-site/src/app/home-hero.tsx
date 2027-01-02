import Link from "next/link";
import { BreakingNewsBanner } from "@/components/BreakingNewsBanner";
import { DiscoveryArticleLink } from "@/components/discovery/DiscoveryArticleLink";
import { ArrowRightOutlined, SearchOutlined } from "@ant-design/icons";
import { Button } from "@repo/ui/button";
import { type NewsCardProps } from "@repo/ui/news-card";
import { EditorialNewsCard } from "@/components/EditorialNewsCard";
import { ShareArticleButton } from "./news/[slug]/ShareArticleButton";
import { absoluteUrl } from "@/lib/seo";
import { SEARCH_MAX_LENGTH } from "@/lib/listParams";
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
    <div className="bg-white dark:bg-reader-background text-neutral-900 dark:text-reader-text">
      <BreakingNewsBanner />
      <section data-motion="none" aria-labelledby="home-title">
        <LayoutWrapper className="py-6 sm:py-10">
          <div className="mx-auto max-w-2xl text-center">
            <h1 id="home-title" className="m-0 font-manrope text-heading-4 font-bold leading-tight tracking-tight text-neutral-900 dark:text-reader-text sm:text-heading-2">News and insights</h1>
            <p className="mx-auto mt-3 max-w-md font-inter text-body-md text-neutral-600 dark:text-reader-muted">The latest stories from NMDC Feed.</p>
            <form action="/news" method="get" role="search" className="mx-auto mt-4 flex max-w-lg items-center gap-2 rounded-xl border border-neutral-300 dark:border-reader-border bg-white dark:bg-reader-background p-1.5">
              <label className="flex min-w-0 flex-1 items-center gap-2 pl-2 text-neutral-600 dark:text-reader-muted">
                <SearchOutlined aria-hidden="true" />
                <input type="search" name="q" aria-label="Search news on homepage" placeholder="Search news" maxLength={SEARCH_MAX_LENGTH} className="min-w-0 w-full border-0 bg-transparent py-2 font-inter text-body-md text-neutral-900 dark:text-reader-text placeholder:text-neutral-500 dark:placeholder:text-reader-muted" />
              </label>
              <Button type="submit" size="lg" className="!h-11 !rounded-lg !px-4 !text-body-sm">Search</Button>
            </form>
          </div>
          <div className={`mt-6 grid gap-8 lg:mt-8 ${lead && news.length ? "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""}`}>
            {lead && (
              <article aria-labelledby="lead-story-title" className="min-w-0">
                <div className="relative">
                  {lead.imageUrl ? (
                    <img src={lead.imageUrl} alt={lead.imageAlt?.trim() || ""} fetchPriority="high" decoding="async" className="block aspect-[16/10] w-full rounded-2xl object-cover" />
                  ) : (
                    <div aria-hidden="true" className="grid aspect-[16/9] w-full place-items-center rounded-2xl bg-neutral-100 dark:bg-reader-surface text-caption text-neutral-600 dark:text-reader-muted">No image available</div>
                  )}
                  {lead.href && <div className="absolute bottom-0 right-0"><ShareArticleButton compact title={lead.title} url={absoluteUrl(lead.href)} /></div>}
                </div>
                <div className="pt-4">
                  <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-inter text-caption text-neutral-600 dark:text-reader-muted">
                    <span className="font-semibold text-brand-600 dark:text-reader-accent">Lead story · {lead.tag}</span>
                    <time>{lead.date}</time>
                    {lead.aiAssisted ? <span className="font-semibold text-neutral-900 dark:text-reader-text">AI-assisted</span> : null}
                  </div>
                  <h2 id="lead-story-title" className="m-0 break-words font-manrope text-heading-4 font-bold text-neutral-900 dark:text-reader-text sm:text-heading-3">
                    <DiscoveryArticleLink source="homepage_lead" className="underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4" href={lead.href ?? "/news"}>{lead.title}</DiscoveryArticleLink>
                  </h2>
                  <p className="mt-3 font-inter text-body-md text-neutral-600 dark:text-reader-muted">{lead.excerpt}</p>
                </div>
              </article>
            )}

            <section data-motion="none" id="news" aria-labelledby="latest-news-title" className="min-w-0">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 dark:border-reader-border pb-3">
                <h2 id="latest-news-title" className="m-0 font-manrope text-heading-5 font-bold text-neutral-900 dark:text-reader-text">Latest stories</h2>
                <Link className="inline-flex min-h-11 items-center gap-2 rounded font-inter text-body-sm font-semibold text-brand-600 dark:text-reader-accent hover:underline" href="/news">All news <ArrowRightOutlined /></Link>
              </div>
              {newsState === "error" ? (
                <p role="alert" className="rounded-xl border border-brand-200 dark:border-reader-border bg-brand-50 dark:bg-reader-accent-wash p-5 text-neutral-900 dark:text-reader-text">News is temporarily unavailable. Please try again shortly.</p>
              ) : newsState === "empty" ? (
                <p role="status" className="rounded-xl bg-neutral-100 dark:bg-reader-surface p-5 text-neutral-700 dark:text-reader-muted">There are no published stories available yet.</p>
              ) : news.length ? (
                <div className="grid gap-4">{news.map((item) => <EditorialNewsCard key={item.href ?? item.title} {...item} compact />)}</div>
              ) : (
                <p role="status" className="rounded-xl bg-neutral-100 dark:bg-reader-surface p-5 text-neutral-700 dark:text-reader-muted">No other published stories are available yet.</p>
              )}
            </section>
          </div>
        </LayoutWrapper>
      </section>

      {showProducts && (productsUnavailable || products.length > 0) && <section id="products" aria-labelledby="published-products-title" className="bg-neutral-50 dark:bg-reader-surface">
        <LayoutWrapper className="py-10 sm:py-14">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><h2 id="published-products-title" className="m-0 font-manrope text-heading-4 font-bold text-neutral-900 dark:text-reader-text">Published products</h2><a className="inline-flex min-h-11 items-center gap-2 font-semibold text-brand-600 dark:text-reader-accent" href="/products">View catalog <ArrowRightOutlined /></a></div>
          {productsUnavailable ? <p role="status" className="rounded-xl bg-white dark:bg-reader-background p-4 text-neutral-800 dark:text-reader-text">Product catalog temporarily unavailable. News remains available above.</p> : <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{products.map((product) => <ProductCard key={product.href ?? product.name} {...product} />)}</div>}
        </LayoutWrapper>
      </section>}

      <section id="about" aria-labelledby="about-title" className="border-t border-neutral-200 dark:border-reader-border">
        <LayoutWrapper className="grid gap-5 py-10 sm:py-14 md:grid-cols-2 md:items-center">
          <h2 id="about-title" className="m-0 font-manrope text-heading-4 font-bold text-neutral-900 dark:text-reader-text">About NMDC Feed</h2>
          <div><p className="font-inter text-body-md text-neutral-600 dark:text-reader-muted">Read published stories and find out how our editorial team works.</p><Link className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-brand-600 dark:text-reader-accent" href="/about">About the portal <ArrowRightOutlined /></Link></div>
        </LayoutWrapper>
      </section>
      <SiteFooter />
    </div>
  );
}
