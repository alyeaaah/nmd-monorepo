import type { Metadata } from "next";
import { listIdParam, listSearchParam } from "@/lib/listParams";
import Link from "next/link";
import { LeftOutlined, RightOutlined } from "@ant-design/icons";
import { NewsCard } from "@repo/ui/news-card";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { getPublicNewsCategories, getPublicNewsPage } from "@/lib/publicApi";
import { newsHref, formatDate, excerptFromArticle, paginationPages } from "@/lib/newsArchive";
import { NewsSearchBox } from "./NewsSearchBox";
import { newsPageHref as pageHref } from "@/lib/newsSearch";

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
    title: "News & Insights | NMDC Feed",
    description:
      "Discover published news, health information, and insights on NMDC Feed.",
    // Each page of the list is its own canonical URL; filters fold into it.
    alternates: { canonical: page > 1 ? `/news?page=${page}` : "/news" },
    // Search results are thin, endless variations: keep them out of the index.
    ...(searchParams?.q !== undefined || searchParams?.categoryId !== undefined
      ? { robots: { index: false, follow: true } } : {}),
  };
}

function normalizedPage(value?: string) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 && page <= Math.floor(2_147_483_647 / PAGE_SIZE) + 1 ? page : 1;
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
              News, health information, and insights.
            </h1>
            <p className="text-body-md font-manrope text-white/75">
              Discover articles and updates published by the NMDC Feed editorial team.
            </p>
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="up">
        <LayoutWrapper className="py-[74px] pb-[94px]">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-5 border-b border-[#15314e17] pb-5">
            <NewsSearchBox categoryId={categoryId} defaultValue={q} />
            <div aria-label="News categories" className="flex flex-wrap gap-3">
              <Link
                className={`min-h-10 rounded-full border px-4 py-2 text-[13px] font-inter font-semibold uppercase ${!categoryId
                    ? "border-[#061f35] bg-[#061f35] text-white"
                    : "border-[#d9e2ea] bg-white text-[#64748B]"
                  }`}
                aria-current={!categoryId ? "true" : undefined}
                href={pageHref({ q, page: !categoryId ? page : 1 })}
              >
                All
              </Link>
              {categoriesResponse.data.map((category) => (
                <Link
                  className={`min-h-10 rounded-full border px-4 py-2 text-[13px] font-inter font-semibold uppercase ${categoryId === category.id
                      ? "border-[#061f35] bg-[#061f35] text-white"
                      : "border-[#d9e2ea] bg-white text-[#64748B]"
                    }`}
                  aria-current={categoryId === category.id ? "true" : undefined}
                  href={pageHref({ q, categoryId: category.id, page: categoryId === category.id ? page : 1 })}
                  key={category.id}
                >
                  {category.name}
                </Link>
              ))}
            </div>
          </div>

          {newsResponse.data.length > 0 ? (
            <div id="news-search-results" className="grid grid-cols-3 gap-6 max-lg:grid-cols-2 max-md:grid-cols-1">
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
              <p>No published news found.</p>
              {(q || categoryId || page > 1) && <Link href="/news" className="mt-4 inline-flex min-h-10 items-center font-semibold text-[#15314e] underline focus-visible:outline focus-visible:outline-2">Clear filters</Link>}
            </div>
          )}

          {totalPages > 1 ? (
            <nav aria-label="News pagination" className="mt-8 flex justify-center">
              <div className="inline-flex items-center gap-2 rounded-lg border border-[#dbe5ee] bg-white p-1">
                {newsResponse.meta.page <= 1 ? (
                  <span aria-disabled="true" aria-label="Previous page" className="grid h-8 w-8 place-items-center text-[#8b9bb0]"><LeftOutlined /></span>
                ) : (
                  <Link aria-label="Previous page" rel="prev" className="grid h-8 w-8 place-items-center rounded-md text-[#15314e] focus-visible:outline focus-visible:outline-2" href={pageHref({ page: Math.min(newsResponse.meta.page - 1, totalPages), q, categoryId })}><LeftOutlined /></Link>
                )}
                {pages.map((candidatePage) => (
                  <Link
                    className={`grid h-8 w-8 place-items-center rounded-md text-[12px] font-black ${candidatePage === newsResponse.meta.page
                        ? "bg-[#c8322b] text-white"
                        : "text-[#8b9bb0]"
                      }`}
                    aria-label={`Page ${candidatePage}`}
                    aria-current={candidatePage === newsResponse.meta.page ? "page" : undefined}
                    href={pageHref({ page: candidatePage, q, categoryId })}
                    key={candidatePage}
                  >
                    {candidatePage}
                  </Link>
                ))}
                {newsResponse.meta.page >= totalPages ? (
                  <span aria-disabled="true" aria-label="Next page" className="grid h-8 w-8 place-items-center text-[#8b9bb0]"><RightOutlined /></span>
                ) : (
                  <Link aria-label="Next page" rel="next" className="grid h-8 w-8 place-items-center rounded-md text-[#15314e] focus-visible:outline focus-visible:outline-2" href={pageHref({ page: newsResponse.meta.page + 1, q, categoryId })}><RightOutlined /></Link>
                )}
              </div>
            </nav>
          ) : null}
        </LayoutWrapper>
      </section>

      <SiteFooter />
    </div>
  );
}
