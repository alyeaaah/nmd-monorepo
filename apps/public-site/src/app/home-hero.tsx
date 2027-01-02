import Link from "next/link";
import { ReaderEmptyState } from "@/components/ReaderEmptyState";
import { ReaderAdSlot } from "@/components/ReaderAdSlot";
import { readerAdPreviewEnabled } from "@/lib/readerAdPreview";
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
            {lead ? (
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
            ) : newsState !== "error" ? <ReaderEmptyState title="Belum ada headline" description="Pilihan redaksi akan tampil ketika tersedia." action={{href:"/news",label:"Jelajahi rubrik"}} /> : null}

            <section data-motion="none" id="news" aria-labelledby="latest-news-title" className="min-w-0">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 dark:border-reader-border pb-3">
                <h2 id="latest-news-title" className="m-0 font-display text-heading-5 font-bold text-neutral-900 dark:text-reader-text">Berita terbaru</h2>
                <Link className="inline-flex min-h-11 items-center gap-2 rounded font-inter text-body-sm font-semibold text-brand-600 dark:text-reader-accent hover:underline" href="/news">Lihat semua <ArrowRightOutlined /></Link>
              </div>
              {newsState === "error" ? (
                <ReaderEmptyState kind="unavailable" title="Berita terbaru sementara tidak tersedia" description="Coba lagi untuk memuat berita." action={{href:"/",label:"Coba lagi"}}/>
              ) : newsState === "empty" ? (
                <ReaderEmptyState title="Belum ada berita terbaru" description="Berita yang baru terbit akan muncul di sini." action={{href:"/news",label:"Lihat semua berita"}}/>
              ) : news.length ? (
                <div className="grid gap-4">{news.map((item) => <EditorialNewsCard key={item.href ?? item.title} {...item} compact />)}</div>
              ) : (
                <ReaderEmptyState title="Belum ada berita lainnya" description="Berita yang baru terbit akan muncul di sini." action={{href:"/news",label:"Lihat semua berita"}}/>
              )}
            </section>
          </div>
        </LayoutWrapper>
      </section>

      {readerAdPreviewEnabled() && <LayoutWrapper><ReaderAdSlot placement="home-after-headlines" preview/></LayoutWrapper>}
      <section aria-labelledby="rubric-highlights" className="border-t border-reader-border bg-reader-background text-reader-text">
        <LayoutWrapper className="py-10">
          <div data-reader-reveal className="mb-6 flex flex-wrap items-center justify-between gap-4"><h2 id="rubric-highlights" className="text-heading-3 font-display font-bold">Sorotan Rubrik</h2><Link href="/news" className="inline-flex min-h-11 items-center rounded-lg bg-reader-secondary px-4 font-semibold text-reader-on-secondary">Semua rubrik</Link></div>
          {!rubricsAvailable ? <ReaderEmptyState kind="unavailable" title="Rubrik sementara tidak tersedia" description="Coba lagi untuk memuat rubrik." action={{href:"/",label:"Coba lagi"}}/> : highlights.length===0 ? <ReaderEmptyState title="Belum ada sorotan" description="Artikel pilihan per rubrik belum tersedia." action={{href:"/news",label:"Jelajahi semua rubrik"}}/> : <div className="grid gap-7 lg:grid-cols-3">{highlights.map(({rubric,lead,latest,state})=><section key={rubric.id} className="min-w-0 border-t border-reader-border pt-4"><div data-reader-reveal className="mb-4 flex items-center justify-between gap-2"><h3 className="font-display text-heading-5 font-bold">{rubric.name}</h3><Link href={`/section/${rubric.slug}`} className="inline-flex min-h-11 items-center text-body-sm font-semibold text-reader-accent">Lihat semua</Link></div>{lead?<div className="grid gap-4"><div className="hidden md:block"><EditorialNewsCard {...lead}/></div><div className="md:hidden"><EditorialNewsCard {...lead} compact/></div>{latest.map(item=><div key={item.href} className="hidden md:block"><EditorialNewsCard {...item} compact/></div>)}</div>:<ReaderEmptyState kind={state==="error"?"unavailable":"empty"} title={state==="error"?"Berita rubrik sementara tidak tersedia":`Belum ada berita ${rubric.name}`} description={state==="error"?"Coba kembali untuk memuat berita.":"Artikel yang terbit akan tampil di rubrik ini."} action={state==="error"?{href:`/section/${rubric.slug}`,label:"Coba lagi"}:{href:"/news",label:"Jelajahi rubrik lain"}}/>}</section>)}</div>}
        </LayoutWrapper>
      </section>
      <section aria-labelledby="visual-stories" className="bg-reader-accent-wash text-reader-text dark:bg-reader-secondary-wash">
        <LayoutWrapper className="py-10"><h2 data-reader-reveal id="visual-stories" className="mb-5 font-display text-heading-3 font-bold">Cerita Visual</h2>
          {visual.stories.length?<div className="grid gap-6 md:grid-cols-3">{visual.stories.map(item=><div key={item.href}><EditorialNewsCard {...item} visual/><Link href={item.href??"/news"} className="inline-flex min-h-11 items-center font-semibold text-reader-accent">Lihat foto <ArrowRightOutlined/></Link></div>)}</div>:<ReaderEmptyState icon="image" kind={visual.state==="error"?"unavailable":"empty"} title={visual.state==="error"?"Cerita visual sementara tidak tersedia":"Belum ada cerita visual"} description={visual.state==="error"?"Coba lagi untuk memuat cerita visual.":"Foto dan video pilihan belum tersedia."} action={visual.state==="error"?{href:"/",label:"Coba lagi"}:{href:"/news",label:"Lihat berita terbaru"}}/>}
        </LayoutWrapper>
      </section>

      {showProducts && (productsUnavailable || products.length > 0) && <section id="products" aria-labelledby="published-products-title" className="bg-neutral-50 dark:bg-reader-surface">
        <LayoutWrapper className="py-10 sm:py-14">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><h2 data-reader-reveal id="published-products-title" className="m-0 font-display text-heading-4 font-bold text-neutral-900 dark:text-reader-text">Produk terbit</h2><a className="inline-flex min-h-11 items-center gap-2 font-semibold text-brand-600 dark:text-reader-accent" href="/products">Lihat katalog <ArrowRightOutlined /></a></div>
          {productsUnavailable ? <ReaderEmptyState kind="unavailable" title="Katalog sementara tidak tersedia" description="Berita tetap dapat dibaca." action={{href:"/products",label:"Coba lagi"}}/> : <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{products.map((product) => <ProductCard key={product.href ?? product.name} {...product} />)}</div>}
        </LayoutWrapper>
      </section>}

      <section id="about" aria-labelledby="about-title" className="border-t border-neutral-200 dark:border-reader-border">
        <LayoutWrapper className="grid gap-5 py-10 sm:py-14 md:grid-cols-2 md:items-center">
          <h2 data-reader-reveal id="about-title" className="m-0 font-display text-heading-4 font-bold text-neutral-900 dark:text-reader-text">Tentang NMDC Feed</h2>
          <div><p className="font-inter text-body-md text-neutral-600 dark:text-reader-muted">Baca berita dan kenali cara tim editorial kami bekerja.</p><Link className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-brand-600 dark:text-reader-accent" href="/about">Tentang portal <ArrowRightOutlined /></Link></div>
        </LayoutWrapper>
      </section>
      <SiteFooter />
    </div>
  );
}
