import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { NewsListItemDto } from "@repo/shared-schema/v1";
import {
  ArrowRightOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { NewsCard } from "@repo/ui/news-card";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { Suspense } from "react";
import { getPublicNewsArticle, getPublicNewsPage } from "@/lib/publicApi";
import { imageResizerDimension } from "@repo/ui/utils/image";
import { plainTextFromRichText, renderableArticleBody } from "@/lib/richText";
import { IconLogoUrl } from "@repo/ui/assets/icons";
import { SITE_NAME, absoluteUrl, jsonLd, socialImageUrl } from "@/lib/seo";
import { ShareArticleButton } from "./ShareArticleButton";

type NewsDetailPageProps = {
  params: { slug: string };
};

// Rendered on demand, then served from cache until the backend revalidates the
// "news" tag (or the fallback TTL in lib/publicApi passes).
export const revalidate = 3600;

/** Pre-render the most recent articles at build; others render on first hit. */
export async function generateStaticParams() {
  try {
    const latest = await getPublicNewsPage({ page: 1, pageSize: 30 });
    return latest.data.flatMap((item) => (item.slug ? [{ slug: item.slug }] : []));
  } catch {
    // API unreachable during build: fall back to on-demand rendering.
    return [];
  }
}

function formatDate(value: string | null) {
  if (!value) return "Recently";
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function excerptFromArticle(article: NewsListItemDto) {
  return plainTextFromRichText(article.metaDescription) || plainTextFromRichText(article.content).slice(0, 155);
}

function newsHref(article: Pick<NewsListItemDto, "slug" | "id">) {
  return `/news/${article.slug ?? article.id}`;
}

export async function generateMetadata({
  params,
}: NewsDetailPageProps): Promise<Metadata> {
  const article = await getPublicNewsArticle(params.slug);

  if (!article || article.publicationStatus !== "PUBLISHED" || article.deletedAt !== null) {
    return { title: "Article Not Found | NMDC Feed" };
  }

  const title = `${article.title} | NMDC Feed`;
  const description = articleDescription(article);
  const url = articlePath(article);
  const image = socialImageUrl(article.thumbnailUrl);
  const author = article.author ?? "NMDC Feed";

  return {
    title,
    description,
    authors: [{ name: author }],
    applicationName: "NMDC Feed",
    // An empty asset href is not hoistable by React's App Router metadata
    // renderer. Omit the link entirely for articles without a thumbnail.
    ...(article.thumbnailUrl
      ? { assets: [imageResizerDimension(article.thumbnailUrl, 300, "w")] }
      : {}),
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      siteName: SITE_NAME,
      locale: "en_NG",
      url,
      title,
      description,
      publishedTime: article.publishedAt ?? article.createdAt,
      modifiedTime: article.updatedAt,
      section: article.category?.name,
      authors: [author],
      images: image ? [{ url: image, alt: article.title }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      images: image ? [image] : undefined,
    },
  };
}

type NewsArticle = NonNullable<Awaited<ReturnType<typeof getPublicNewsArticle>>>;

function articlePath(article: Pick<NewsArticle, "slug" | "id">) {
  return `/news/${article.slug ?? article.id}`;
}

/** The editor's meta description (dashboard news form), else the opening of the body. */
function articleDescription(article: NewsArticle) {
  return (
    plainTextFromRichText(article.metaDescription) ||
    plainTextFromRichText(article.content).slice(0, 155)
  );
}

/** schema.org NewsArticle, for Google's article and Top Stories results. */
function newsArticleJsonLd(article: NewsArticle) {
  const image = socialImageUrl(article.thumbnailUrl);
  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.title.slice(0, 110),
    description: articleDescription(article),
    mainEntityOfPage: absoluteUrl(articlePath(article)),
    ...(image ? { image: [image] } : {}),
    datePublished: article.publishedAt ?? article.createdAt,
    dateModified: article.updatedAt,
    ...(article.category ? { articleSection: article.category.name } : {}),
    author: article.author
      ? { "@type": "Person", name: article.author }
      : { "@type": "Organization", name: SITE_NAME, url: absoluteUrl("/") },
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: absoluteUrl("/"),
      logo: { "@type": "ImageObject", url: absoluteUrl(IconLogoUrl) },
    },
  };
}

export default async function NewsDetailPage({ params }: NewsDetailPageProps) {
  const article = await getPublicNewsArticle(params.slug);

  if (!article || article.publicationStatus !== "PUBLISHED" || article.deletedAt !== null) notFound();
  const contentHtml = renderableArticleBody(article.content);
  const summary = plainTextFromRichText(article.metaDescription);
  const author = article.author?.trim();
  const category = article.category;
  const categoryHref = category && (category.slug
    ? `/section/${encodeURIComponent(category.slug)}`
    : `/news?categoryId=${encodeURIComponent(category.id)}`);
  const publishedAt = article.publishedAt ?? article.createdAt;
  const updatedAt = Date.parse(article.updatedAt) > Date.parse(publishedAt) ? article.updatedAt : null;

  return (
    <div className="overflow-hidden bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(newsArticleJsonLd(article))} />
      <LayoutWrapper className="py-9 pb-[80px]">
          <nav aria-label="Breadcrumb" className="mb-7 flex min-w-0 flex-wrap items-center gap-2 font-sans text-[13px] font-medium leading-none tracking-normal text-[#8b9bb0]">
            <Link href="/">Home</Link>
            <span>&gt;</span>
            <Link href="/news">News & Insights</Link>
            <span>&gt;</span>
            <span aria-current="page" className="min-w-0 break-words text-[#c8322b]">{article.title}</span>
          </nav>

          <article aria-labelledby="article-headline" className="mx-auto min-w-0 max-w-[850px]">
            <header>
              <h1 id="article-headline" className="m-0 break-words font-display text-[30px] font-semibold leading-tight tracking-[-0.69px] text-[#15314e] sm:text-[38.4px]">
                {article.title}
              </h1>
              {summary ? <p className="mt-4 break-words text-[18px] leading-relaxed text-[#617186]">{summary}</p> : null}
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-body-sm leading-relaxed text-[#617186]">
                {author ? <span className="inline-flex min-w-0 items-center gap-2 break-words"><UserOutlined aria-hidden="true" /> By {author}</span> : null}
                <span>{article.publishedAt ? "Published" : "Article date"} <time dateTime={publishedAt}>{formatDate(publishedAt)}</time></span>
                {updatedAt ? <span>Updated <time dateTime={updatedAt}>{formatDate(updatedAt)}</time></span> : null}
                {categoryHref && category ? (
                  <Link href={categoryHref} className="rounded border border-[#d9e2ea] px-3 py-1 font-semibold text-navy-500 underline hover:text-brand-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                    {category.name}
                  </Link>
                ) : null}
              </div>
              <ShareArticleButton title={article.title} url={absoluteUrl(articlePath(article))} />
            </header>

            {article.thumbnailUrl ? (
              <figure className="m-0 mt-8 overflow-hidden rounded-xl">
                <img alt={article.thumbnailAltText?.trim() || article.title}
                  className="block h-auto max-h-[520px] w-full max-w-full object-contain"
                  src={article.thumbnailUrl} />
              </figure>
            ) : null}

            {contentHtml ? (
              <div className="news-detail-content mt-8 min-w-0 max-w-full"
                dangerouslySetInnerHTML={{ __html: contentHtml }} />
            ) : null}
          </article>

          {/* Streams in after the article: never blocks the main content. */}
          <Suspense fallback={null}>
            <RelatedNews
              articleId={article.id}
              categoryId={article.categoryId ?? undefined}
            />
          </Suspense>
      </LayoutWrapper>

      <SiteFooter />
    </div>
  );
}

async function RelatedNews({
  articleId,
  categoryId,
}: {
  articleId: string;
  categoryId?: string;
}) {
  const related = await getPublicNewsPage({ page: 1, pageSize: 4, categoryId })
    .then((response) => {
      const seen = new Set([articleId]);
      return response.data.filter(item => {
        if (seen.has(item.id) || item.publicationStatus !== "PUBLISHED" || item.deletedAt !== null) return false;
        seen.add(item.id);
        return true;
      }).slice(0, 3);
    })
    .catch(() => [] as NewsListItemDto[]);
  if (related.length === 0) return null;

  return (
    <section className="mt-[86px]" aria-labelledby="related-articles-title">
      <div className="mb-6 flex items-center justify-between gap-8">
        <h2 id="related-articles-title" className="m-0 text-heading-3 text-[28px] font-normal text-gray-darkCharcoal">
          Related Articles
        </h2>
        <Link
          className="inline-flex items-center gap-2 text-[13.5px] font-inter font-semibold text-[#18a9c6]"
          href="/news"
        >
          All updates <ArrowRightOutlined />
        </Link>
      </div>
      <div className="grid grid-cols-3 gap-6 max-lg:grid-cols-1">
        {related.map((item) => (
          <NewsCard
            date={formatDate(item.publishedAt ?? item.createdAt)}
            excerpt={excerptFromArticle(item)}
            href={newsHref(item)}
            imageUrl={item.thumbnailUrl ?? undefined}
            key={item.id}
            tag={item.category?.name ?? "News"}
            title={item.title}
          />
        ))}
      </div>
    </section>
  );
}
