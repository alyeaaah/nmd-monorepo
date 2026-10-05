import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { NewsDto, NewsListItemDto } from "@repo/shared-schema/v1";
import {
  ArrowRightOutlined,
  ShareAltOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { NewsCard } from "@repo/ui/news-card";
import { PlaceholderImage } from "@repo/ui/placeholder-image";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { clientEnv } from "@/config/env";
import { imageResizerDimension } from "@repo/ui/utils/image";

type NewsDetailPageProps = {
  params: { slug: string };
};

type NewsDetailResponse = {
  data: NewsDto;
};

type NewsListResponse = {
  data: NewsListItemDto[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
  };
};

async function fetchPublicNewsDetail(slug: string): Promise<NewsDto | null> {
  const isNumeric = /^\d+$/.test(slug);
  const basePath = isNumeric
    ? `/api/v1/public/news/${slug}`
    : `/api/v1/public/news/slug/${slug}`;
  const url = new URL(basePath, clientEnv.API_URL);
  const response = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });

  if (response.status === 404) return null;
  if (!response.ok)
    throw new Error(`Unable to fetch public news ${slug}`);

  const payload = (await response.json()) as NewsDetailResponse;
  return payload.data;
}

async function fetchRelatedNews(article: NewsDto): Promise<NewsListItemDto[]> {
  const url = new URL("/api/v1/public/news", clientEnv.API_URL);
  url.searchParams.set("page", "1");
  url.searchParams.set("pageSize", "4");
  url.searchParams.set("sortBy", "publishedAt");
  url.searchParams.set("sortOrder", "desc");
  if (article.categoryId) url.searchParams.set("categoryId", article.categoryId);

  const response = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) return [];

  const payload = (await response.json()) as NewsListResponse;
  return payload.data.filter((item) => item.id !== article.id).slice(0, 3);
}

function formatDate(value: string | null) {
  if (!value) return "Recently";
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function textFromHtml(value: string | null) {
  return (value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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
  return `Read the latest update from ${article.category?.name ?? "Dexa Nigeria"}.`;
}

function newsHref(article: Pick<NewsListItemDto, "slug" | "id">) {
  return `/news/${article.slug ?? article.id}`;
}

export async function generateMetadata({
  params,
}: NewsDetailPageProps): Promise<Metadata> {
  const article = await fetchPublicNewsDetail(params.slug);

  if (!article) {
    return { title: "Article Not Found | Dexa Nigeria" };
  }

  return {
    title: `${article.title} | Dexa Nigeria`,
    description: textFromHtml(decodeURIComponent(article.content ?? "")).slice(0, 155),
    authors: [{ name: article.author ?? "Dexa Nigeria" }],
    applicationName: "Dexa Nigeria",
    assets: [
      article.thumbnailUrl ? imageResizerDimension(article.thumbnailUrl, 300, "w") : ""
    ],
    openGraph: {
      title: `${article.title} | Dexa Nigeria`,
      description: textFromHtml(decodeURIComponent(article.content ?? "")).slice(0, 155),
      type: "article",
      images: [
        {
          url: article.thumbnailUrl ? imageResizerDimension(article.thumbnailUrl, 300, "w") : "",
          alt: article.title,
        }
      ],
    },
  };
}

export default async function NewsDetailPage({ params }: NewsDetailPageProps) {
  const article = await fetchPublicNewsDetail(params.slug);
  article?.content && (article.content = decodeURIComponent(article.content));

  if (!article) notFound();

  const relatedArticles = await fetchRelatedNews(article);
  const category = article.category?.name ?? "News";
  const publishedDate = formatDate(article.publishedAt ?? article.createdAt);

  return (
    <div className="overflow-hidden bg-white">
      <main>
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
                  <UserOutlined /> {article.author ?? "Dexa Nigeria"}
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

            <div className="mt-8 overflow-hidden rounded-[12px] max-[720px]:[&>div]:min-h-[300px]">
              {article.thumbnailUrl ? (
                <img
                  alt={article.title}
                  className="min-h-[460px] w-full object-cover max-[720px]:min-h-[300px]"
                  src={article.thumbnailUrl}
                />
              ) : (
                <PlaceholderImage label={article.title} />
              )}
            </div>

            <div
              className="news-detail-content flex flex-col gap-2  mx-0 mt-8 max-w-[100%] break-words"
              dangerouslySetInnerHTML={{
                __html: applyContentHeadingClasses(article.content ?? ""),
              }}
            />
          </article>

          {relatedArticles.length > 0 ? (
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
              <div className="grid grid-cols-3 gap-6 max-[900px]:grid-cols-1">
                {relatedArticles.map((item) => (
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
          ) : null}
        </LayoutWrapper>
      </main>

      <SiteFooter />
    </div>
  );
}
