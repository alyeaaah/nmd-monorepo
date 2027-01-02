import { ReaderEmptyState } from "@/components/ReaderEmptyState";
import { ReaderAdSlot } from "@/components/ReaderAdSlot";
import { readerAdPreviewEnabled } from "@/lib/readerAdPreview";
import { splitSanitizedArticleForAd } from "@/lib/articleAdBoundary";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { newsVideoPublishedSchema, type NewsListItemDto } from "@repo/shared-schema/v1";
import {
  ArrowRightOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { EditorialNewsCard as NewsCard } from "@/components/EditorialNewsCard";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { Suspense } from "react";
import { getPublicNewsArticle, getPublicNewsPage, getPublicAuthorProfile, getActiveTopicSlugs } from "@/lib/publicApi";
import { topicPageHref } from "@/lib/topicPage";
import { authorPageHref } from "@/lib/authorPage";
import { imageResizerDimension } from "@repo/ui/utils/image";
import { plainTextFromRichText, renderableArticleBody } from "@/lib/richText";
import { PUBLICATION_LOCALE, SITE_NAME, absoluteUrl, jsonLd, publicImageUrl, socialImageUrl } from "@/lib/seo";
import { DiscoveryArticleArrival } from "@/components/discovery/DiscoveryArticleLink";
import { ShareArticleButton } from "./ShareArticleButton";
import { ArticleVideo } from "./ArticleVideo";
import { ArticleGallery } from "./ArticleGallery";
import { newsHref, excerptFromArticle } from "@/lib/newsArchive";

type NewsDetailPageProps = {
  params: { slug: string };
};

// Catalog visibility in the shared layout is request-scoped. Do not
// prerender article HTML with stale navigation or article metadata. The
// request-scoped detail fetch is fresh even if cache refresh failed.
export const revalidate = 3600;

function formatDate(value: string | null) {
  if (!value) return "Recently";
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

type NewsArticle = NonNullable<Awaited<ReturnType<typeof getPublicNewsArticle>>>;

function isPublicArticle(article: NewsArticle | null): article is NewsArticle {
  return Boolean(article && article.publicationStatus === "PUBLISHED" && article.deletedAt === null);
}

/** Public metadata, visible dates and share use the same live revision DTO.
 * The API preserves story.publishedAt on corrections, and projects the
 * approved (not working) revision's updatedAt. */
function articleSeo(article: NewsArticle) {
  const summary = plainTextFromRichText(article.metaDescription);
  const description = summary || plainTextFromRichText(article.content).slice(0, 155)
    || "Read the latest published news and insights on NMDC Feed.";
  const url = absoluteUrl(newsHref(article));
  const cover = publicImageUrl(article.thumbnailUrl);
  const image = socialImageUrl(cover);
  const imageAlt = article.thumbnailAltText?.trim() || article.title;
  const author = article.author?.trim() || undefined;
  const publishedAt = article.publishedAt ?? undefined;
  const articleDate = publishedAt ?? article.createdAt;
  const updatedAt = Date.parse(article.updatedAt) > Date.parse(articleDate) ? article.updatedAt : undefined;
  // An approval can update the revision milliseconds before the story's first
  // publication. Never advertise a modification timestamp before publication.
  const modifiedAt = updatedAt ?? publishedAt;
  return { title: article.title, summary, description, url, cover, image, imageAlt, author,
    section: article.category?.name, publishedAt, articleDate, updatedAt, modifiedAt };
}

export async function generateMetadata({ params }: NewsDetailPageProps): Promise<Metadata> {
  let article: NewsArticle | null;
  try { article = await getPublicNewsArticle(params.slug); }
  catch { return {title:"Artikel sementara tidak tersedia | NMDC Feed",description:"Layanan berita sementara tidak tersedia.",robots:{index:false,follow:false},openGraph:null,twitter:null,alternates:null}; }
  if (!isPublicArticle(article)) {
    return {
      title: "Article Not Found | NMDC Feed",
      description: "This article is not available.",
      robots: { index: false, follow: false },
      openGraph: null,
      twitter: null,
      alternates: null,
    };
  }
  const seo = articleSeo(article);
  const { title, description, url, cover, image, imageAlt, author, section, publishedAt, modifiedAt } = seo;
  return {
    title: `${title} | ${SITE_NAME}`,
    description,
    authors: author ? [{ name: author }] : undefined,
    applicationName: SITE_NAME,
    // Preserve the existing asset link only for a validated non-empty cover.
    ...(cover ? { assets: [imageResizerDimension(cover, 300, "w")] } : {}),
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      siteName: SITE_NAME,
      ...(PUBLICATION_LOCALE ? { locale: PUBLICATION_LOCALE } : {}),
      url, title, description,
      publishedTime: publishedAt,
      modifiedTime: modifiedAt,
      section,
      authors: author ? [author] : undefined,
      images: image ? [{ url: image, alt: imageAlt }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title, description,
      images: image ? [{ url: image, alt: imageAlt }] : undefined,
    },
  };
}

/** Same values as canonical metadata and the article itself, without unsafe
 * JSON interpolation or invented author/correction information. */
function newsArticleJsonLd(seo: ReturnType<typeof articleSeo>) {
  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: seo.title,
    description: seo.description,
    url: seo.url,
    mainEntityOfPage: seo.url,
    ...(seo.image ? { image: [seo.image] } : {}),
    datePublished: seo.publishedAt,
    dateModified: seo.modifiedAt,
    articleSection: seo.section,
    ...(seo.author ? { author: { "@type": "Person", name: seo.author } } : {}),
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: absoluteUrl("/"),
      logo: { "@type": "ImageObject", url: absoluteUrl("/brand/nmdc-feed.jpeg") },
    },
  };
}

export default async function NewsDetailPage({ params }: NewsDetailPageProps) {
  const article = await getPublicNewsArticle(params.slug);

  if (!isPublicArticle(article)) notFound();
  const seo = articleSeo(article);
  // The article data cache can retain an old author record. Link only after
  // a fresh current-profile check succeeds; on outage leave the frozen byline.
  const identity = article.publicAuthor ? await getPublicAuthorProfile(article.publicAuthor.slug).catch(()=>null) : null;
  const authorHref = identity ? authorPageHref(identity.slug) : null;
  const topicSlugs=[...new Set((article.topics??[]).map(topic=>topic.slug))].sort().slice(0,10);
  const activeTopics=new Set(await getActiveTopicSlugs(topicSlugs.join(",")).catch(()=>[]));
  const contentHtml = renderableArticleBody(article.content);
  const adBoundary = readerAdPreviewEnabled() ? splitSanitizedArticleForAd(contentHtml) : null;
  const videoCandidate = newsVideoPublishedSchema.safeParse(article.video);
  const video = videoCandidate.success && videoCandidate.data.poster.url === article.thumbnailUrl &&
    videoCandidate.data.poster.altText === article.thumbnailAltText ? videoCandidate.data : null;
  // Only the approved public DTO is consumed. Preserve its array order and
  // avoid sending registry identities or invalid asset URLs to the browser.
  const gallery = (article.gallery ?? []).map(({ url, altText, caption, credit }) => {
    const safeUrl = publicImageUrl(url);
    return { url: safeUrl?.startsWith("https://") ? safeUrl : undefined, altText, caption, credit };
  });
  const { summary, author, articleDate, updatedAt, cover, imageAlt } = seo;
  const corrections = article.publishedCorrections ?? (article.materialCorrection && article.correctionNote
    ? [{ note: article.correctionNote, publishedAt: article.updatedAt }]
    : []);
  const category = article.category;
  const categoryHref = category && (category.slug
    ? `/section/${encodeURIComponent(category.slug)}`
    : `/news?categoryId=${encodeURIComponent(category.id)}`);

  return (
    <div className="bg-reader-background text-reader-text">
      <DiscoveryArticleArrival href={newsHref(article)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(newsArticleJsonLd(seo))} />
      <LayoutWrapper className="py-6 pb-12 sm:py-10 sm:pb-16">
          <nav aria-label="Jejak halaman" className="mb-5 flex min-w-0 flex-wrap items-center gap-2 font-inter text-caption font-medium text-reader-muted">
            <Link href="/">Home</Link>
            <span>&gt;</span>
            <Link href="/news">News & Insights</Link>
            <span>&gt;</span>
            <span aria-current="page" className="min-w-0 break-words text-reader-accent">{article.title}</span>
          </nav>

          <div className="grid min-w-0 gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <article aria-labelledby="article-headline" className="min-w-0">
            <header>
              <h1 id="article-headline" className="m-0 break-words font-manrope text-heading-4 sm:text-heading-3 lg:text-heading-2 font-bold text-reader-text">
                {article.title}
              </h1>
              {summary ? <p className="mt-4 break-words font-inter text-body-lg text-reader-muted">{summary}</p> : null}
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-body-sm leading-relaxed text-reader-muted">
                {author ? <span className="inline-flex min-w-0 items-center gap-2 break-words"><UserOutlined aria-hidden="true" /> Oleh {authorHref ? <Link href={authorHref} className="rounded font-semibold underline underline-offset-4 focus-visible:outline focus-visible:outline-2">{author}</Link> : author}</span> : null}
                <span>{article.publishedAt ? "Published" : "Article date"} <time dateTime={articleDate}>{formatDate(articleDate)}</time></span>
                {updatedAt ? <span>Updated <time dateTime={updatedAt}>{formatDate(updatedAt)}</time></span> : null}
                {categoryHref && category ? (
                  <Link href={categoryHref} className="rounded border border-reader-border px-3 py-1 font-semibold text-reader-text underline hover:text-reader-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                    {category.name}
                  </Link>
                ) : null}
              </div>
              {article.topics?.length?<ul aria-label="Topik artikel" className="mt-3 flex list-none flex-wrap gap-2 p-0">{article.topics.map(topic=><li key={topic.slug} className="rounded border border-reader-border px-3 py-1 text-body-sm text-reader-text">{activeTopics.has(topic.slug)?<Link href={topicPageHref(topic.slug)} className="rounded font-semibold underline underline-offset-4 focus-visible:outline focus-visible:outline-2">{topic.name}</Link>:topic.name}</li>)}</ul>:null}
              {article.aiDisclosure?<aside aria-label="Pengungkapan bantuan AI" className="mt-4 rounded-lg border border-reader-border bg-reader-surface p-3 text-body-sm text-reader-text">
                <span className="font-semibold">{article.aiDisclosure.label}</span> · Kontribusi draf oleh <Link className="font-semibold underline underline-offset-4" href="/authors/nmdc-ai-desk">{article.aiDisclosure.contributor}</Link>. Editor manusia meninjau dan menyetujui artikel ini sebelum diterbitkan.
              </aside>:null}
              <div className="mt-4 flex flex-wrap items-start gap-x-5 gap-y-2">
              <ShareArticleButton title={seo.title} url={seo.url} />
              <Link href={`/contact?topic=correction&articleUrl=${encodeURIComponent(seo.url)}#contact-form`}
                className="inline-flex min-h-11 items-center text-body-sm font-semibold text-reader-text underline underline-offset-4 focus-visible:outline focus-visible:outline-2">
                Suggest a correction
              </Link>
              </div>
            </header>

            {/* Editorial corrections are important information; do not hide them behind scroll-reveal animation. */}
            {corrections.length ? (
              <section aria-labelledby="article-corrections" className="mt-6 grid gap-3 rounded-lg border border-reader-border bg-reader-surface p-4 !animate-none">
                <h2 id="article-corrections" className="m-0 text-heading-7 font-semibold text-reader-text">Koreksi</h2>
                <ol className="m-0 grid list-none gap-3 p-0">
                  {corrections.map((correction, index) => (
                    <li key={`${correction.publishedAt}-${index}`} className="min-w-0 border-t border-reader-border pt-3 first:border-t-0 first:pt-0 !animate-none">
                      <time className="text-body-sm font-semibold text-reader-muted" dateTime={correction.publishedAt}>{formatDate(correction.publishedAt)}</time>
                      <p className="mb-0 mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-reader-text">{correction.note}</p>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
            {video ? <ArticleVideo key={article.id+":"+article.updatedAt} video={video} credit={article.thumbnailCredit}/> : cover ? (
              <figure className="m-0 mt-8 overflow-hidden rounded-xl">
                <img alt={imageAlt}
                  className="block h-auto max-h-[520px] w-full max-w-full object-contain"
                  src={cover} />
                {article.thumbnailCredit?.trim() ? (
                  <figcaption className="mt-2 break-words [overflow-wrap:anywhere] text-body-sm leading-relaxed text-reader-muted !animate-none">Credit: {article.thumbnailCredit.trim()}</figcaption>
                ) : null}
              </figure>
            ) : null}

            {contentHtml ? (
              adBoundary ? <div className="mt-8 min-w-0 max-w-full"><div className="news-detail-content" dangerouslySetInnerHTML={{__html:adBoundary.lede}}/><ReaderAdSlot placement="article-after-lede" preview/><div className="news-detail-content" dangerouslySetInnerHTML={{__html:adBoundary.remainder}}/></div> : <div className="news-detail-content mt-8 min-w-0 max-w-full" dangerouslySetInnerHTML={{ __html: contentHtml }} />
            ) : null}
            {gallery.length ? <ArticleGallery key={`${article.id}:${article.updatedAt}`} photos={gallery} /> : null}
          </article>

          {/* Streams in after the article: never blocks the main content. */}
          <Suspense fallback={<ReaderEmptyState kind="loading" title="Memuat berita terkait"/>}>
            <RelatedNews
              articleId={article.id}
              categoryId={article.categoryId ?? undefined}
              categoryHref={categoryHref ?? "/news"}
            />
          </Suspense>
          </div>
      </LayoutWrapper>

      <SiteFooter />
    </div>
  );
}

async function RelatedNews({
  articleId,
  categoryId, categoryHref,
}: {
  articleId: string;
  categoryId?: string;
  categoryHref: string;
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
    .catch(() => null);

  return (
    <section data-motion="none" className="min-w-0 lg:border-l lg:border-reader-border lg:pl-6" aria-labelledby="related-articles-title">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 id="related-articles-title" className="m-0 font-display text-heading-4 font-bold text-reader-text">
          Berita terkait
        </h2>
        <Link
          className="inline-flex items-center gap-2 text-body-sm font-inter font-semibold text-reader-accent"
          href="/news"
        >
          Semua berita <ArrowRightOutlined />
        </Link>
      </div>
      {!related ? <ReaderEmptyState kind="unavailable" title="Berita terkait sementara tidak tersedia" description="Berita utama tetap bisa dibaca." action={{href:categoryHref,label:"Kembali ke rubrik"}}/> : related.length===0 ? <ReaderEmptyState title="Belum ada artikel terkait" description="Kami akan menampilkan artikel relevan di sini." action={{href:categoryHref,label:"Kembali ke rubrik"}}/> : <div className="grid grid-cols-1 gap-4">
        {related.map((item) => (
          <NewsCard
              aiAssisted={Boolean(item.aiDisclosure)}
            date={formatDate(item.publishedAt ?? item.createdAt)}
            excerpt={excerptFromArticle(item)}
            href={newsHref(item)}
            imageUrl={item.thumbnailUrl ?? undefined} imageAlt={item.thumbnailAltText} imageCredit={item.thumbnailCredit}
            compact
            key={item.id}
            tag={item.category?.name ?? "News"}
            title={item.title}
          />
        ))}
      </div>}
    </section>
  );
}
