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

async function fetchPublicNewsDetail(id: string): Promise<NewsDto | null> {
  const url = new URL(`/api/v1/public/news/${id}`, clientEnv.API_URL);
  const response = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });

  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Unable to fetch public news ${id}`);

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

function excerptFromArticle(article: NewsListItemDto) {
  return `Read the latest update from ${article.category?.name ?? "Dexa Nigeria"}.`;
}

function newsHref(article: Pick<NewsListItemDto, "id">) {
  return `/news/${article.id}`;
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
    description: textFromHtml(article.content).slice(0, 155),
  };
}

export default async function NewsDetailPage({ params }: NewsDetailPageProps) {
  const article = await fetchPublicNewsDetail(params.slug);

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
            <span className="text-[#c8322b]">Detail Artikel</span>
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
              className="news-detail-content mx-auto mt-8 max-w-[1050px] text-[20px] font-normal leading-[150%] tracking-normal text-[#7a8796] [&_a]:text-[#18a9c6] [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-[24px] [&_h2]:font-bold [&_h2]:text-[#15314e] [&_h3]:mb-2 [&_h3]:mt-7 [&_h3]:text-[22px] [&_h3]:font-bold [&_h3]:text-[#15314e] [&_img]:my-8 [&_img]:rounded-[12px] [&_img]:w-full [&_p]:mb-6 [&_p]:mt-0"
              dangerouslySetInnerHTML={{ __html: article.content ?? "" }}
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
