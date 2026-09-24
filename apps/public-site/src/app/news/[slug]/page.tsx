import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRightOutlined,
  ShareAltOutlined,
  UserOutlined
} from "@ant-design/icons";
import { NewsCard } from "@repo/ui/news-card";
import { PlaceholderImage } from "@repo/ui/placeholder-image";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { getNewsArticle, newsArticles, newsHref, newsList } from "@/data/news";

type NewsDetailPageProps = {
  params: { slug: string };
};

export function generateStaticParams() {
  return newsList.map((article) => ({ slug: article.slug }));
}

export function generateMetadata({ params }: NewsDetailPageProps): Metadata {
  const article = getNewsArticle(params.slug);

  if (!article) {
    return { title: "Article Not Found | Dexa Nigeria" };
  }

  return {
    title: `${article.title} | Dexa Nigeria`,
    description: article.excerpt
  };
}

const pageWidth = "mx-auto w-[min(calc(100%_-_56px),1180px)] max-[720px]:w-[min(calc(100%_-_40px),1180px)]";

export default function NewsDetailPage({ params }: NewsDetailPageProps) {
  const article = getNewsArticle(params.slug);

  if (!article) notFound();

  const relatedArticles = newsArticles
    .filter((item) => item.slug !== article.slug)
    .slice(0, 3);

  return (
    <div className="overflow-hidden bg-white">
      <main className={`${pageWidth} py-9 pb-[80px]`}>
        <nav className="mb-7 flex flex-wrap items-center gap-2 text-[12px] font-bold text-[#8b9bb0]">
          <Link href="/">Home</Link>
          <span>&gt;</span>
          <Link href="/news">News & Insights</Link>
          <span>&gt;</span>
          <span className="text-[#c8322b]">Detail Artikel</span>
        </nav>

        <article>
          <header>
            <h1 className="m-0 max-w-[980px] font-display text-[clamp(34px,4vw,52px)] font-extrabold leading-tight text-[#15314e]">
              {article.title}
            </h1>
            <div className="mt-6 flex flex-wrap items-center gap-5 text-[14px] font-semibold text-[#617186]">
              <span className="inline-flex items-center gap-2">
                <UserOutlined /> {article.author}
              </span>
              <span>-</span>
              <time>{article.date}</time>
              <span>-</span>
              <span className="rounded border border-[#d9e2ea] bg-white px-3 py-1 text-[11px] font-black uppercase text-[#8b9bb0]">
                {article.tag}
              </span>
              <button className="grid h-8 w-8 place-items-center rounded-full text-[#18a9c6]" type="button">
                <ShareAltOutlined />
              </button>
            </div>
          </header>

          <div className="mt-8 overflow-hidden rounded-[12px] [&>div]:min-h-[460px] [&>div]:border-0 max-[720px]:[&>div]:min-h-[300px]">
            <PlaceholderImage label={article.heroLabel} />
          </div>

          <div className="mx-auto mt-8 max-w-[1050px]">
            <p className="m-0 text-[22px] font-black leading-relaxed text-[#15314e]">
              {article.body.lead}
            </p>
            <div className="mt-8 grid gap-7 text-[19px] font-semibold leading-relaxed text-[#7a8796]">
              {article.body.paragraphs.map((paragraph) => (
                <p className="m-0" key={paragraph}>{paragraph}</p>
              ))}
            </div>

            {article.body.sections.map((section) => (
              <section className="mt-8" key={section.title}>
                <div className="overflow-hidden rounded-[12px] [&>div]:min-h-[330px] [&>div]:border-0">
                  <PlaceholderImage label={section.imageLabel} />
                </div>
                <h2 className="mt-8 mb-2 text-[22px] font-black leading-tight text-[#15314e]">
                  {section.title}
                </h2>
                <div className="grid gap-1 text-[18px] font-semibold leading-relaxed text-[#7a8796]">
                  {section.paragraphs.map((paragraph) => (
                    <p className="m-0" key={paragraph}>{paragraph}</p>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </article>

        <section className="mt-[86px]">
          <div className="mb-6 flex items-center justify-between gap-8">
            <h2 className="m-0 text-[26px] font-black text-[#15314e]">Related Articles</h2>
            <Link className="inline-flex items-center gap-2 text-[13px] font-black text-[#18a9c6]" href="/news">
              All updates <ArrowRightOutlined />
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-6 max-[900px]:grid-cols-1">
            {relatedArticles.map((item) => (
              <NewsCard
                date={item.date}
                excerpt={item.excerpt}
                href={newsHref(item)}
                key={item.slug}
                tag={item.tag}
                title={item.title}
              />
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
