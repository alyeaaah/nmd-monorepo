import Link from "next/link";
import type { loadRubricHighlights, loadVisualStories } from "@/lib/readerRubrics";
import { BreakingNewsBanner } from "@/components/BreakingNewsBanner";
import { DiscoveryArticleLink } from "@/components/discovery/DiscoveryArticleLink";
import { ArrowRightOutlined, SearchOutlined } from "@ant-design/icons";
import { Button } from "@repo/ui/button";
import { type NewsCardProps } from "@repo/ui/news-card";
import { EditorialNewsCard } from "@/components/EditorialNewsCard";
import { ReaderThumbnail } from "@/components/ReaderThumbnail";
import { absoluteUrl } from "@/lib/seo";
import { SEARCH_MAX_LENGTH } from "@/lib/listParams";
import { ProductCard, type ProductCardProps } from "@repo/ui/product-card";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";

type HomeHeroProps = {
  highlights: Awaited<ReturnType<typeof loadRubricHighlights>>;
  rubricsAvailable: boolean;
  visual: Awaited<ReturnType<typeof loadVisualStories>>;
  products?: ProductCardProps[];
  showProducts?: boolean;
  productsUnavailable?: boolean;
  lead?: NewsCardProps | null;
  news?: NewsCardProps[];
  newsState: "ready" | "empty" | "error";
};

export function HomeHero({
  products = [],
  highlights, rubricsAvailable, visual,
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
          <h1 id="home-title" className="sr-only">Berita terkini NMDC Feed</h1>
          <div className={`mt-6 grid gap-8 lg:mt-8 ${lead && news.length ? "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""}`}>
            {lead && (
              <article aria-labelledby="lead-story-title" className="relative min-w-0">
                <ReaderThumbnail imageUrl={lead.imageUrl} alt={lead.imageAlt} title={lead.title} url={lead.href?absoluteUrl(lead.href):undefined} lead/>
                {lead.imageCredit&&<p className="mt-1 text-caption text-reader-muted">{lead.imageCredit}</p>}
                <div className={`pt-4 ${lead.imageUrl?"lg:absolute lg:bottom-5 lg:left-5 lg:right-20 lg:rounded-xl lg:bg-neutral-900/85 lg:p-5 lg:text-white [&_*]:lg:!text-white":""}`}>
                  <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-inter text-caption text-neutral-600 dark:text-reader-muted">
                    <span className="font-semibold text-brand-600 dark:text-reader-accent">Berita utama · {lead.tag}</span>
                    <time>{lead.date}</time>
                    {lead.aiAssisted ? <span className="font-semibold text-neutral-900 dark:text-reader-text">AI-assisted</span> : null}
                  </div>
                  <h2 id="lead-story-title" className="m-0 break-words font-display text-heading-4 font-bold text-neutral-900 dark:text-reader-text sm:text-heading-3">
                    <DiscoveryArticleLink source="homepage_lead" className="underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4" href={lead.href ?? "/news"}>{lead.title}</DiscoveryArticleLink>
                  </h2>
                  <p className="mt-3 font-inter text-body-md text-neutral-600 dark:text-reader-muted">{lead.excerpt}</p>
                </div>
              </article>
            )}

            <section data-motion="none" id="news" aria-labelledby="latest-news-title" className="min-w-0">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 dark:border-reader-border pb-3">
                <h2 id="latest-news-title" className="m-0 font-display text-heading-5 font-bold text-neutral-900 dark:text-reader-text">Berita terbaru</h2>
                <Link className="inline-flex min-h-11 items-center gap-2 rounded font-inter text-body-sm font-semibold text-brand-600 dark:text-reader-accent hover:underline" href="/news">Lihat semua <ArrowRightOutlined /></Link>
              </div>
              {newsState === "error" ? (
                <p role="alert" className="rounded-xl border border-brand-200 dark:border-reader-border bg-brand-50 dark:bg-reader-accent-wash p-5 text-neutral-900 dark:text-reader-text">Berita sementara tidak tersedia. Coba lagi nanti.</p>
              ) : newsState === "empty" ? (
                <p role="status" className="rounded-xl bg-neutral-100 dark:bg-reader-surface p-5 text-neutral-700 dark:text-reader-muted">Belum ada berita yang diterbitkan.</p>
              ) : news.length ? (
                <div className="grid gap-4">{news.map((item) => <EditorialNewsCard key={item.href ?? item.title} {...item} compact />)}</div>
              ) : (
                <p role="status" className="rounded-xl bg-neutral-100 dark:bg-reader-surface p-5 text-neutral-700 dark:text-reader-muted">Belum ada berita lainnya.</p>
              )}
            </section>
          </div>
        </LayoutWrapper>
      </section>

      <section aria-labelledby="rubric-highlights" className="border-t border-reader-border bg-reader-background text-reader-text">
        <LayoutWrapper className="py-10">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4"><h2 id="rubric-highlights" className="text-heading-3 font-display font-bold">Sorotan Rubrik</h2><Link href="/news" className="inline-flex min-h-11 items-center rounded-lg bg-reader-secondary px-4 font-semibold text-reader-on-secondary">Semua rubrik</Link></div>
          {!rubricsAvailable ? <p role="alert">Rubrik sementara tidak tersedia.</p> : highlights.length===0 ? <p role="status">Belum ada rubrik aktif.</p> : <div className="grid gap-7 lg:grid-cols-3">{highlights.map(({rubric,lead,latest,state})=><section key={rubric.id} className="min-w-0 border-t border-reader-border pt-4"><div className="mb-4 flex items-center justify-between gap-2"><h3 className="font-display text-heading-5 font-bold">{rubric.name}</h3><Link href={`/section/${rubric.slug}`} className="inline-flex min-h-11 items-center text-body-sm font-semibold text-reader-accent">Lihat semua</Link></div>{lead?<div className="grid gap-4"><div className="hidden md:block"><EditorialNewsCard {...lead}/></div><div className="md:hidden"><EditorialNewsCard {...lead} compact/></div>{latest.map(item=><div key={item.href} className="hidden md:block"><EditorialNewsCard {...item} compact/></div>)}</div>:<p role={state==="error"?"alert":"status"} className="rounded-xl bg-reader-surface p-4 text-reader-muted">{state==="error"?"Berita rubrik sementara tidak tersedia.":"Belum ada berita di rubrik ini."}</p>}</section>)}</div>}
        </LayoutWrapper>
      </section>
      <section aria-labelledby="visual-stories" className="bg-reader-accent-wash text-reader-text dark:bg-reader-secondary-wash">
        <LayoutWrapper className="py-10"><h2 id="visual-stories" className="mb-5 font-display text-heading-3 font-bold">Cerita Visual</h2>
          {visual.stories.length?<div className="grid gap-6 md:grid-cols-3">{visual.stories.map(item=><div key={item.href}><EditorialNewsCard {...item} visual/><Link href={item.href??"/news"} className="inline-flex min-h-11 items-center font-semibold text-reader-accent">Lihat foto <ArrowRightOutlined/></Link></div>)}</div>:<p role={visual.state==="error"?"alert":"status"} className="rounded-xl border border-reader-border p-5 text-reader-muted">{visual.state==="error"?"Cerita visual sementara tidak tersedia.":"Belum ada cerita foto yang diterbitkan."}</p>}
        </LayoutWrapper>
      </section>

      {showProducts && (productsUnavailable || products.length > 0) && <section id="products" aria-labelledby="published-products-title" className="bg-neutral-50 dark:bg-reader-surface">
        <LayoutWrapper className="py-10 sm:py-14">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><h2 id="published-products-title" className="m-0 font-display text-heading-4 font-bold text-neutral-900 dark:text-reader-text">Produk terbit</h2><a className="inline-flex min-h-11 items-center gap-2 font-semibold text-brand-600 dark:text-reader-accent" href="/products">Lihat katalog <ArrowRightOutlined /></a></div>
          {productsUnavailable ? <p role="status" className="rounded-xl bg-white dark:bg-reader-background p-4 text-neutral-800 dark:text-reader-text">Product catalog temporarily unavailable. News remains available above.</p> : <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{products.map((product) => <ProductCard key={product.href ?? product.name} {...product} />)}</div>}
        </LayoutWrapper>
      </section>}

      <section id="about" aria-labelledby="about-title" className="border-t border-neutral-200 dark:border-reader-border">
        <LayoutWrapper className="grid gap-5 py-10 sm:py-14 md:grid-cols-2 md:items-center">
          <h2 id="about-title" className="m-0 font-display text-heading-4 font-bold text-neutral-900 dark:text-reader-text">Tentang NMDC Feed</h2>
          <div><p className="font-inter text-body-md text-neutral-600 dark:text-reader-muted">Baca berita dan kenali cara tim editorial kami bekerja.</p><Link className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-brand-600 dark:text-reader-accent" href="/about">Tentang portal <ArrowRightOutlined /></Link></div>
        </LayoutWrapper>
      </section>
      <SiteFooter />
    </div>
  );
}
