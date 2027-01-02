import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { DiscoveryArticleLink } from "@/components/discovery/DiscoveryArticleLink";
import { EditorialNewsCard as NewsCard } from "@/components/EditorialNewsCard";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { getPublicNewsCategoryBySlug, getPublicNewsPage } from "@/lib/publicApi";
import { excerptFromArticle, formatDate, newsHref, paginationPages } from "@/lib/newsArchive";
import { normalizeSectionPage, SECTION_PAGE_SIZE, sectionPageHref } from "@/lib/sectionPage";

type Props = { params: { slug: string }; searchParams?: { page?: string | string[] } };

// Preserve the difference between an unavailable API and a missing category.
const loadSection = cache(async (slug: string) => {
  try {
    const section = await getPublicNewsCategoryBySlug(slug);
    return section ? { state: "ready" as const, section } : { state: "missing" as const };
  } catch {
    return { state: "outage" as const };
  }
});

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const result = await loadSection(params.slug);
  if (result.state !== "ready") return {
    title: result.state === "missing" ? "Section not found | NMDC Feed" : "Section unavailable | NMDC Feed",
    robots: { index: false, follow: true },
  };
  const page = normalizeSectionPage(searchParams?.page);
  return {
    title: `${result.section.name}${page > 1 ? ` – Page ${page}` : ""} | NMDC Feed`,
    description: result.section.description?.trim() || `Published news in ${result.section.name} on NMDC Feed.`,
    alternates: { canonical: sectionPageHref(result.section.slug, page) },
  };
}

const pageLink = "inline-flex min-h-10 min-w-10 items-center justify-center rounded-md border border-[#dbe5ee] bg-white px-3 text-sm font-semibold text-[#15314e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#061f35]";

function Outage({ href }: { href: string }) {
  return <div role="alert" className="rounded-2xl border border-[#dbe5ee] bg-white p-8 text-center text-[#15314e]">
    <p>News is temporarily unavailable. Please try again shortly.</p>
    <a className={`${pageLink} mt-4`} href={href}>Try again</a>
  </div>;
}

export default async function SectionPage({ params, searchParams }: Props) {
  const page = normalizeSectionPage(searchParams?.page);
  const result = await loadSection(params.slug);
  if (result.state === "missing") notFound();
  if (result.state === "outage") return <div className="bg-[#f4f8fb]">
    <LayoutWrapper className="py-16">
      <h1 className="mb-6 font-manrope text-3xl font-semibold">Section temporarily unavailable</h1>
      <Outage href={sectionPageHref(params.slug, page)} />
    </LayoutWrapper>
    <SiteFooter />
  </div>;
  const { section } = result;
  const href = sectionPageHref(section.slug, page);
  const response = await getPublicNewsPage({ page, pageSize: SECTION_PAGE_SIZE, categoryId: section.id, sortBy: "publishedAt" }).catch(() => null);
  const totalPages = response ? Math.max(1, Math.ceil(response.meta.total / response.meta.pageSize)) : 1;
  const current = response?.meta.page ?? page;
  const pages = paginationPages(current, totalPages);

  return <div className="overflow-hidden bg-[#f4f8fb]">
    <section className="bg-[#061f35] text-white">
      <LayoutWrapper className="py-14 md:py-[70px]">
        <Link className="inline-flex min-h-10 items-center text-sm font-semibold underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4" href="/news">All news</Link>
        <h1 className="mt-3 break-words font-manrope text-3xl font-semibold leading-tight md:text-[46.4px]">{section.name}</h1>
        {section.description?.trim() && <p className="mt-3 max-w-2xl break-words text-white/75">{section.description}</p>}
      </LayoutWrapper>
    </section>
    <section aria-label={`Published news in ${section.name}`}>
      <LayoutWrapper className="py-10 md:py-[74px]">
        <h2 className="sr-only">Latest published news</h2>
        {!response ? <Outage href={href} /> : response.data.length > 0 ? (
          <div id="section-stories" className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {response.data.map(article => <NewsCard
              aiAssisted={Boolean(article.aiDisclosure)}
              key={article.id} date={formatDate(article.publishedAt ?? article.createdAt)}
              excerpt={excerptFromArticle(article)} href={newsHref(article)}
              imageUrl={article.thumbnailUrl ?? undefined} imageAlt={article.thumbnailAltText} tag={article.category?.name ?? section.name} title={article.title}
              renderLink={props=><DiscoveryArticleLink {...props} source="section" />}
            />)}
          </div>
        ) : <div className="rounded-2xl border border-[#dbe5ee] bg-white p-8 text-center text-[#64748B]">
          {page > 1 ? <><p>No published news on this page.</p><Link className={`${pageLink} mt-4`} href={sectionPageHref(section.slug)}>Back to first page</Link></> : <p>No published news in this section yet.</p>}
        </div>}
        {response && totalPages > 1 && <nav aria-label="Section pagination" className="mt-8 flex flex-wrap items-center justify-center gap-2">
          {current > 1 && <Link className={pageLink} rel="prev" href={sectionPageHref(section.slug, Math.min(current - 1, totalPages))}>Previous</Link>}
          {pages.map(candidate => <Link key={candidate} aria-label={`Page ${candidate}`} aria-current={candidate === current ? "page" : undefined} className={`${pageLink} ${candidate === current ? "!bg-[#061f35] !text-white" : ""}`} href={sectionPageHref(section.slug, candidate)}>{candidate}</Link>)}
          {current < totalPages && <Link className={pageLink} rel="next" href={sectionPageHref(section.slug, current + 1)}>Next</Link>}
        </nav>}
      </LayoutWrapper>
    </section>
    <SiteFooter />
  </div>;
}
