import { PUBLIC_NEWS_SEARCH_MAX_PAGE } from "@repo/shared-schema";
import { ReaderEmptyState } from "@/components/ReaderEmptyState";
import type { Metadata } from "next";
import { listIdParam, listSearchParam } from "@/lib/listParams";
import Link from "next/link";
import { LeftOutlined, RightOutlined } from "@ant-design/icons";
import { EditorialNewsCard as NewsCard } from "@/components/EditorialNewsCard";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { getPublicNewsCategories, getPublicNewsPage } from "@/lib/publicApi";
import { newsHref, formatDate, excerptFromArticle, paginationPages } from "@/lib/newsArchive";
import { DiscoveryArticleLink } from "@/components/discovery/DiscoveryArticleLink";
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
  const page = normalizedPage(searchParams?.page,Boolean(listSearchParam(searchParams?.q)));
  return {
    title: "News & Insights | NMDC Feed",
    description:
      "Discover published news, stories, and insights on NMDC Feed.",
    // Each page of the list is its own canonical URL; filters fold into it.
    alternates: { canonical: page > 1 ? `/news?page=${page}` : "/news" },
    // Search results are thin, endless variations: keep them out of the index.
    ...(searchParams?.q !== undefined || searchParams?.categoryId !== undefined
      ? { robots: { index: false, follow: true } } : {}),
  };
}

function normalizedPage(value?: string, search=false) {
  const page = Number(value);
  const max=search?PUBLIC_NEWS_SEARCH_MAX_PAGE:Math.floor(2_147_483_647 / PAGE_SIZE) + 1;
  return Number.isSafeInteger(page) && page > 0 && page <= max ? page : 1;
}

export default async function NewsPage({ searchParams }: NewsPageProps) {
  const q = listSearchParam(searchParams?.q);
  const categoryId = listIdParam(searchParams?.categoryId);
  const page = normalizedPage(searchParams?.page,Boolean(q));
  const [newsResponse, categoriesResponse] = await Promise.all([
    getPublicNewsPage({ page, pageSize: PAGE_SIZE, q, categoryId }).catch(() => null),
    getPublicNewsCategories().catch(() => null),
  ]);
  const rawTotalPages=Math.max(1,newsResponse?Math.ceil(newsResponse.meta.total/newsResponse.meta.pageSize):1);
  const totalPages=q?Math.min(PUBLIC_NEWS_SEARCH_MAX_PAGE,rawTotalPages):rawTotalPages;
  const current = newsResponse?.meta.page ?? page;
  const pages = paginationPages(current, totalPages);

  return (
    <div className="bg-reader-background text-reader-text">
      <section data-motion="none" className="border-b border-reader-border">
        <LayoutWrapper className="py-6 sm:py-10">
          <div className="w-full max-w-2xl flex flex-col gap-3">
            <p className="font-inter text-caption font-semibold text-reader-accent">
              Jelajahi NMDC Feed
            </p>
            <h1 className="m-0 font-manrope font-bold break-words text-heading-4 sm:text-heading-2 text-reader-text">
              Berita terbaru
            </h1>
            <p className="font-inter text-body-md text-reader-muted">
              Telusuri berita berdasarkan rubrik atau kata kunci.
            </p>
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="none">
        <LayoutWrapper className="py-6 sm:py-10">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-reader-border pb-5">
            <NewsSearchBox categoryId={categoryId} defaultValue={q} page={page} resultTotal={newsResponse?.meta.total ?? null} />
            <nav aria-label="Rubrik berita" className="flex w-full max-w-full gap-2 overflow-x-auto px-1 py-1 sm:flex-wrap">
              <Link
                className={`min-h-11 inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-4 py-2 text-body-sm font-inter font-semibold ${!categoryId
                    ? "border-neutral-900 bg-neutral-900 text-white"
                    : "border-reader-border bg-reader-background text-reader-muted hover:border-brand-500"
                  }`}
                aria-current={!categoryId ? "true" : undefined}
                href={pageHref({ q, page: !categoryId ? page : 1 })}
              >
                All
              </Link>
              {categoriesResponse?.data.map((category) => (
                <Link
                  className={`min-h-11 inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-4 py-2 text-body-sm font-inter font-semibold ${categoryId === category.id
                      ? "border-neutral-900 bg-neutral-900 text-white"
                      : "border-reader-border bg-reader-background text-reader-muted hover:border-brand-500"
                    }`}
                  aria-current={categoryId === category.id ? "true" : undefined}
                  href={pageHref({ q, categoryId: category.id, page: categoryId === category.id ? page : 1 })}
                  key={category.id}
                >
                  {category.name}
                </Link>
              ))}
            </nav>
            {!categoriesResponse && <ReaderEmptyState kind="unavailable" title="Rubrik sementara tidak tersedia" description="Hasil berita yang tersedia tetap dapat dibaca." action={{href:pageHref({q,categoryId,page}),label:"Coba lagi"}}/>}
          </div>

          <h2 className="mb-2 text-heading-5 font-semibold text-reader-text">Berita terbit</h2>
          {newsResponse && <p role="status" aria-live="polite" aria-atomic="true" className="mb-5 text-body-sm text-reader-muted">{newsResponse.meta.total} berita ditemukan.</p>}
          {q && rawTotalPages>PUBLIC_NEWS_SEARCH_MAX_PAGE?<p role="status" className="mb-3 text-caption">Search pagination is limited to the first {PUBLIC_NEWS_SEARCH_MAX_PAGE * PAGE_SIZE} matches. Refine the search to find more specific stories.</p>:null}
          {!newsResponse ? (
            <ReaderEmptyState kind="unavailable" icon="search" title="Berita sementara tidak tersedia" description="Coba lagi tanpa kehilangan kata kunci atau filter." action={{href:pageHref({q,categoryId,page}),label:"Coba lagi"}}/>
          ) : newsResponse.data.length > 0 ? (
            <div id="news-search-results" className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {newsResponse.data.map((article) => (
                <NewsCard mobileCompact
              aiAssisted={Boolean(article.aiDisclosure)}
                  date={formatDate(article.publishedAt ?? article.createdAt)}
                  excerpt={excerptFromArticle(article)}
                  href={newsHref(article)}
                  imageUrl={article.thumbnailUrl ?? undefined} imageAlt={article.thumbnailAltText} imageCredit={article.thumbnailCredit}
                  key={article.id}
                  tag={article.category?.name ?? "News"}
                  title={article.title}
                  renderLink={q ? props => <DiscoveryArticleLink {...props} source="search" /> : undefined}
                />
              ))}
            </div>
          ) : (
            <ReaderEmptyState icon="search" title={q||categoryId||page>1?"Tidak ada hasil":"Belum ada berita terbaru"} description={q||categoryId||page>1?"Coba kata kunci lain atau hapus filter.":"Berita yang baru terbit akan muncul di sini."} action={q||categoryId||page>1?{href:"/news",label:"Hapus filter"}:undefined}/>
          )}

          {newsResponse && totalPages > 1 ? (
            <nav aria-label="News pagination" className="mt-8 flex justify-center">
              <div className="flex flex-wrap justify-center items-center gap-2 rounded-lg border border-reader-border bg-reader-background p-1">
                {newsResponse.meta.page <= 1 ? (
                  <span aria-disabled="true" aria-label="Sebelumnya page" className="grid h-11 w-11 place-items-center text-[#8b9bb0]"><LeftOutlined /></span>
                ) : (
                  <Link aria-label="Sebelumnya page" rel="prev" className="grid h-11 w-11 place-items-center rounded-md text-reader-text focus-visible:outline focus-visible:outline-2" href={pageHref({ page: Math.min(newsResponse.meta.page - 1, totalPages), q, categoryId })}><LeftOutlined /></Link>
                )}
                {pages.map((candidatePage) => (
                  <Link
                    className={`grid h-11 w-11 place-items-center rounded-md text-body-sm font-semibold ${candidatePage === newsResponse.meta.page
                        ? "bg-brand-500 text-white"
                        : "text-reader-muted"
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
                  <span aria-disabled="true" aria-label="Berikutnya page" className="grid h-11 w-11 place-items-center text-[#8b9bb0]"><RightOutlined /></span>
                ) : (
                  <Link aria-label="Berikutnya page" rel="next" className="grid h-11 w-11 place-items-center rounded-md text-reader-text focus-visible:outline focus-visible:outline-2" href={pageHref({ page: newsResponse.meta.page + 1, q, categoryId })}><RightOutlined /></Link>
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
