import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { NewsListItemDto } from "@repo/shared-schema/v1";
import {
  ArrowRightOutlined,
  ShareAltOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { NewsCard } from "@repo/ui/news-card";
import { PlaceholderImage } from "@repo/ui/placeholder-image";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { Suspense } from "react";
import { getPublicNewsArticle, getPublicNewsPage } from "@/lib/publicApi";
import { imageResizerDimension } from "@repo/ui/utils/image";
import { plainTextFromRichText, renderableRichText } from "@/lib/richText";
import { IconLogoUrl } from "@repo/ui/assets/icons";
import { SITE_NAME, absoluteUrl, jsonLd, socialImageUrl } from "@/lib/seo";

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

// Article body headings render one step smaller than the page's own headings
// (content h1 -> text-heading-3, h2 -> text-heading-4, and so on).
const CONTENT_HEADING_CLASS: Record<string, string> = {
  h1: "text-heading-3",
  h2: "text-heading-4",
  h3: "text-heading-5",
  h4: "text-heading-6",
  h5: "text-heading-7",
};

function applyContentHeadingClasses(html: string): string {
  return html.replace(
    /<(h[1-5])(\s[^>]*)?>/gi,
    (match, tag: string, attrs = "") => {
      const cls = CONTENT_HEADING_CLASS[tag.toLowerCase()];
      if (!cls) return match;
      if (/\bclass\s*=/.test(attrs)) {
        return `<${tag}${attrs.replace(
          /class\s*=\s*(["'])(.*?)\1/i,
          (_m: string, q: string, existing: string) =>
            `class=${q}${existing} ${cls}${q}`
        )}>`;
      }
      return `<${tag}${attrs} class="${cls}">`;
    }
  );
}

function excerptFromArticle(article: NewsListItemDto) {
  // The CMS meta description is the card excerpt (QA #42); the generic line
  // is only a fallback for articles saved without one.
  return (
    article.metaDescription?.trim() ||
    `Read the latest update from ${article.category?.name ?? "NMDC Feed"}.`
  );
}

function newsHref(article: Pick<NewsListItemDto, "slug" | "id">) {
  return `/news/${article.slug ?? article.id}`;
}

export async function generateMetadata({
  params,
}: NewsDetailPageProps): Promise<Metadata> {
  const article = await getPublicNewsArticle(params.slug);

  if (!article) {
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

  if (!article) notFound();
  const contentHtml = applyContentHeadingClasses(
    renderableRichText(article.content),
  );

  const category = article.category?.name ?? "News";
  const publishedDate = formatDate(article.publishedAt ?? article.createdAt);

  return (
    <div className="overflow-hidden bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(newsArticleJsonLd(article))} />
      <LayoutWrapper className="py-9 pb-[80px]">
          <nav className="mb-7 flex flex-wrap items-center gap-2 font-sans text-[13px] font-medium leading-none tracking-normal text-[#8b9bb0]">
            <Link href="/">Home</Link>
            <span>&gt;</span>
            <Link href="/news">News & Insights</Link>
            <span>&gt;</span>
            <span className="text-[#c8322b]">{article.title}</span>
          </nav>

          <article>
            <header>
              <h1 className="m-0 max-w-[980px] font-display text-[38.4px] font-semibold leading-[43px] tracking-[-0.69px] text-[#15314e]">
                {article.title}
              </h1>
              <div className="mt-6 flex flex-wrap items-center gap-5 text-[18px] font-normal leading-[29.25px] tracking-normal align-middle text-[#617186]">
                <span className="inline-flex items-center gap-2">
                  <UserOutlined /> {article.author ?? "NMDC Feed"}
                </span>
                <span>-</span>
                <time>{publishedDate}</time>
                <span>-</span>
                <span className="rounded border border-[#d9e2ea] bg-white px-3 py-1 text-[14.5px] font-normal leading-[24.65px] tracking-normal text-[#8b9bb0]">
                  {category}
                </span>
                <button
                  className="grid h-8 w-8 place-items-center rounded-full text-[#18a9c6]"
                  type="button"
                >
                  <ShareAltOutlined />
                </button>
              </div>
            </header>

            <div className="mt-8 overflow-hidden rounded-[12px] max-md:[&>div]:min-h-[300px]">
              {article.thumbnailUrl ? (
                <img
                  alt={article.thumbnailAltText ?? article.title}
                  className="min-h-[460px] w-full object-cover max-md:min-h-[300px]"
                  src={article.thumbnailUrl}
                />
              ) : (
                <PlaceholderImage label={article.title} />
              )}
            </div>

            <div
              className="news-detail-content flex flex-col gap-2  mx-0 mt-8 max-w-[100%] break-words"
              dangerouslySetInnerHTML={{
                __html: contentHtml,
              }}
            />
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
    .then((response) => response.data.filter((item) => item.id !== articleId).slice(0, 3))
    .catch(() => [] as NewsListItemDto[]);
  if (related.length === 0) return null;

  return (
    <section className="mt-[86px]">
      <div className="mb-6 flex items-center justify-between gap-8">
        <h2 className="m-0 text-heading-3 text-[28px] font-normal text-gray-darkCharcoal">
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
