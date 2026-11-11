import type { Metadata } from "next";
import { listIdParam, listSearchParam } from "@/lib/listParams";
import Link from "next/link";
import type { NewsListItemDto } from "@repo/shared-schema/v1";
import { LeftOutlined, RightOutlined } from "@ant-design/icons";
import { NewsCard } from "@repo/ui/news-card";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { getPublicNewsCategories, getPublicNewsPage } from "@/lib/publicApi";
import { plainTextFromRichText } from "@/lib/richText";
import { NewsSearchBox } from "./NewsSearchBox";

const PAGE_SIZE = 9;

type NewsPageProps = {
  searchParams?: {
    q?: string;
    categoryId?: string;
    page?: string;
  };
};

export function generateMetadata({ searchParams }: NewsPageProps): Metadata {
  const page = normalizedPage(searchParams?.page);
  return {
    title: "News & Insights | Dexa Nigeria",
    description:
      "Verified corporate announcements, product information, and health updates from Dexa in Nigeria.",
    // Each page of the list is its own canonical URL; filters fold into it.
    alternates: { canonical: page > 1 ? `/news?page=${page}` : "/news" },
    // Search results are thin, endless variations: keep them out of the index.
    ...(searchParams?.q ? { robots: { index: false, follow: true } } : {}),
  };
}

function normalizedPage(value?: string) {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

function newsHref(article: Pick<NewsListItemDto, "slug" | "id">) {
  return `/news/${article.slug ?? article.id}`;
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
  // The CMS meta description is the card excerpt (QA #42); the generic line
  // is only a fallback for articles saved without one.
  return (
    plainTextFromRichText(article.metaDescription) || plainTextFromRichText(article.content) ||
    `Read the latest update from ${article.category?.name ?? "Dexa Nigeria"}.`
  );
}

function pageHref(params: {
  page?: number;
  q?: string;
  categoryId?: string;
}) {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.categoryId) query.set("categoryId", params.categoryId);
  if (params.page && params.page > 1) query.set("page", String(params.page));
  const suffix = query.toString();
  return suffix ? `/news?${suffix}` : "/news";
}

function paginationPages(currentPage: number, totalPages: number) {
  const start = Math.max(1, Math.min(currentPage - 2, totalPages - 4));
  const end = Math.min(totalPages, start + 4);
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

export default async function NewsPage({ searchParams }: NewsPageProps) {
  const q = listSearchParam(searchParams?.q);
  const categoryId = listIdParam(searchParams?.categoryId);
  const page = normalizedPage(searchParams?.page);
  const [newsResponse, categoriesResponse] = await Promise.all([
    getPublicNewsPage({ page, pageSize: PAGE_SIZE, q, categoryId }),
    getPublicNewsCategories(),
  ]);
  const totalPages = Math.max(
    1,
    Math.ceil(newsResponse.meta.total / newsResponse.meta.pageSize),
  );
  const pages = paginationPages(newsResponse.meta.page, totalPages);

  return (
    <div className="overflow-hidden bg-[#f4f8fb]">
      <section data-motion="left" className="bg-[#061f35] text-white">
        <LayoutWrapper className="py-[70px] pb-[76px]">
          <div className="max-w-[50%] max-md:w-full flex flex-col gap-3">
            <p className="inline-flex items-center gap-3 text-white/75 text-manrope font-semibold text-sm tracking-[2.3px] uppercase before:block before:h-px before:w-10 before:bg-[#19a9c7]">
              News & Insight
            </p>
            <h1 className="font-manrope font-semibold text-[46.4px] leading-tight text-white">
              News, health information, and corporate updates.
            </h1>
            <p className="text-body-md font-manrope text-white/75">
              A record of verified corporate announcements, product and health information
              from Dexa in Nigeria, published as it is reviewed and approved.
            </p>
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="up">
        <LayoutWrapper className="py-[74px] pb-[94px]">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-5 border-b border-[#15314e17] pb-5">
            <NewsSearchBox categoryId={categoryId} defaultValue={q} />
            <div className="flex flex-wrap gap-3">
              <Link
                className={`min-h-10 rounded-full border px-4 py-2 text-[13px] font-inter font-semibold uppercase ${!categoryId
                    ? "border-[#061f35] bg-[#061f35] text-white"
                    : "border-[#d9e2ea] bg-white text-[#64748B]"
                  }`}
                href={pageHref({ q })}
              >
                All
              </Link>
              {categoriesResponse.data.map((category) => (
                <Link
                  className={`min-h-10 rounded-full border px-4 py-2 text-[13px] font-inter font-semibold uppercase ${categoryId === category.id
                      ? "border-[#061f35] bg-[#061f35] text-white"
                      : "border-[#d9e2ea] bg-white text-[#64748B]"
                    }`}
                  href={pageHref({ q, categoryId: category.id })}
                  key={category.id}
                >
                  {category.name}
                </Link>
              ))}
            </div>
          </div>

          {newsResponse.data.length > 0 ? (
            <div className="grid grid-cols-3 gap-6 max-lg:grid-cols-2 max-md:grid-cols-1">
              {newsResponse.data.map((article) => (
                <NewsCard
                  date={formatDate(article.publishedAt ?? article.createdAt)}
                  excerpt={excerptFromArticle(article)}
                  href={newsHref(article)}
                  imageUrl={article.thumbnailUrl ?? undefined}
                  key={article.id}
                  tag={article.category?.name ?? "News"}
                  title={article.title}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#dbe5ee] bg-white p-8 text-center text-[#64748B]">
              No published news found.
            </div>
          )}

          {totalPages > 1 ? (
            <nav aria-label="News pagination" className="mt-8 flex justify-center">
              <div className="inline-flex items-center gap-2 rounded-lg border border-[#dbe5ee] bg-white p-1">
                <Link
                  aria-disabled={newsResponse.meta.page <= 1}
                  className={`grid h-8 w-8 place-items-center rounded-md ${newsResponse.meta.page <= 1
                      ? "pointer-events-none text-[#c4cbd5]"
                      : "text-[#8b9bb0]"
                    }`}
                  href={pageHref({
                    page: newsResponse.meta.page - 1,
                    q,
                    categoryId,
                  })}
                >
                  <LeftOutlined />
                </Link>
                {pages.map((candidatePage) => (
                  <Link
                    className={`grid h-8 w-8 place-items-center rounded-md text-[12px] font-black ${candidatePage === newsResponse.meta.page
                        ? "bg-[#c8322b] text-white"
                        : "text-[#8b9bb0]"
                      }`}
                    href={pageHref({ page: candidatePage, q, categoryId })}
                    key={candidatePage}
                  >
                    {candidatePage}
                  </Link>
                ))}
                <Link
                  aria-disabled={newsResponse.meta.page >= totalPages}
                  className={`grid h-8 w-8 place-items-center rounded-md ${newsResponse.meta.page >= totalPages
                      ? "pointer-events-none text-[#c4cbd5]"
                      : "text-[#8b9bb0]"
                    }`}
                  href={pageHref({
                    page: newsResponse.meta.page + 1,
                    q,
                    categoryId,
                  })}
                >
                  <RightOutlined />
                </Link>
              </div>
            </nav>
          ) : null}
        </LayoutWrapper>
      </section>

      <SiteFooter />
    </div>
  );
}
