import { ArrowRightOutlined } from "@ant-design/icons";
import { NewsCard, type NewsCardProps } from "@repo/ui/news-card";
import { ProductCard, type ProductCardProps } from "@repo/ui/product-card";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";

type HomeHeroProps = { products?: ProductCardProps[]; news?: NewsCardProps[] };

export function HomeHero({ products = [], news = [] }: HomeHeroProps) {
  return (
    <div className="bg-white">
      <section className="bg-[#061f35] text-white">
        <LayoutWrapper className="grid gap-8 py-24 md:grid-cols-[3fr_2fr] md:items-center md:py-32">
          <div>
            <p className="text-caption font-semibold uppercase tracking-widest text-white/70">NMDC Feed</p>
            <h1 className="m-0 text-heading-1 font-bold text-white">News and insights, in one place.</h1>
            <p className="mt-6 max-w-xl text-body-lg text-white/75">Discover the latest published stories, information, and updates from NMDC Feed.</p>
            <a className="ds-btn ds-btn-lg ds-btn-white mt-8 w-max" href="/news">Browse news <ArrowRightOutlined /></a>
          </div>
          <div aria-hidden="true" className="grid gap-4 rounded-3xl border border-white/20 bg-white/5 p-8">
            <span className="h-3 w-20 rounded bg-[#19a9c7]" />
            {[100, 80, 60].map((width) => <span key={width} className="h-3 rounded bg-white/25" style={{ width: `${width}%` }} />)}
            <span className="mt-5 h-32 rounded-xl border border-white/15 bg-white/10" />
          </div>
        </LayoutWrapper>
      </section>
      <section id="news">
        <LayoutWrapper className="py-16 md:py-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div><p className="text-caption uppercase text-gray-bodyText">News & Insights</p><h2 className="m-0 text-heading-3 font-semibold text-navy-500">Latest stories</h2></div>
            <a className="inline-flex items-center gap-2 font-semibold text-brand-500" href="/news">All news <ArrowRightOutlined /></a>
          </div>
          {news.length ? <div className="grid gap-6 md:grid-cols-3">{news.map((item) => <NewsCard key={item.href ?? item.title} {...item} />)}</div> : <p className="rounded-2xl bg-navy-100 p-6 text-navy-500">No articles are available here right now. Visit the news page to browse published stories.</p>}
        </LayoutWrapper>
      </section>
      {products.length > 0 && <section id="products" className="bg-[#f4f8fb]">
        <LayoutWrapper className="py-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4"><h2 className="m-0 text-heading-3 font-semibold text-navy-500">Published products</h2><a className="font-semibold text-brand-500" href="/products">View catalog <ArrowRightOutlined /></a></div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{products.map((product) => <ProductCard key={product.href ?? product.name} {...product} />)}</div>
        </LayoutWrapper>
      </section>}
      <section id="about">
        <LayoutWrapper className="grid gap-6 py-16 md:grid-cols-2 md:items-center">
          <h2 className="m-0 text-heading-3 font-semibold text-navy-500">About NMDC Feed</h2>
          <div><p className="text-body-md text-gray-bodyText">A news portal for discovering published articles and relevant information. Our editorial dashboard helps authorized staff manage and update content.</p><a className="mt-4 inline-flex items-center gap-2 font-semibold text-brand-500" href="/about">About the portal <ArrowRightOutlined /></a></div>
        </LayoutWrapper>
      </section>
      <SiteFooter />
    </div>
  );
}
