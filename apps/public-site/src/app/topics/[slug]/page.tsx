import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicTopicArchive } from "@/lib/publicApi";
import { TOPIC_PAGE_SIZE, MAX_TOPIC_PAGE, topicPageHref, normalizeTopicPage } from "@/lib/topicPage";
import { excerptFromArticle, formatDate, newsHref, paginationPages } from "@/lib/newsArchive";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { EditorialNewsCard as NewsCard } from "@/components/EditorialNewsCard";

export const revalidate=0;
type Props={params:{slug:string};searchParams?:{page?:string|string[]}};
const load=cache(async(slug:string,page:number)=>{
  try{
    const archive=await getPublicTopicArchive(slug,page,TOPIC_PAGE_SIZE);
    return archive?{state:"ready" as const,archive}:{state:"missing" as const};
  }catch{return {state:"outage" as const};}
});
export async function generateMetadata({params,searchParams}:Props):Promise<Metadata>{
  const page=normalizeTopicPage(searchParams?.page),result=await load(params.slug,page);
  if(result.state!=="ready")return {title:result.state==="missing"?"Topic not found | NMDC Feed":"Topic unavailable | NMDC Feed",robots:{index:false,follow:true}};
  const {topic,meta}=result.archive;
  const beyond=page>Math.max(1,Math.ceil(meta.total/meta.pageSize));
  return {title:`${topic.name}${page>1?` – Page ${page}`:""} | NMDC Feed`,
    description:`Published stories about ${topic.name} on NMDC Feed.`,
    alternates:{canonical:topicPageHref(topic.slug,page)},...(beyond?{robots:{index:false,follow:true}}:{})};
}

const pager="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md border border-slate-200 bg-white px-3 text-body-sm font-semibold text-navy-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";

export default async function PublicTopicPage({params,searchParams}:Props){
  const page=normalizeTopicPage(searchParams?.page),result=await load(params.slug,page);
  if(result.state==="missing")notFound();
  if(result.state==="outage")return <div className="bg-white">
    <LayoutWrapper className="py-16"><h1 className="text-heading-3 font-semibold text-navy-500">Topic temporarily unavailable</h1>
      <p role="alert" className="text-body-md">Published stories are temporarily unavailable. Please try again shortly.</p>
      <Link href="/news" className={pager}>Browse news</Link>
    </LayoutWrapper><SiteFooter/>
  </div>;
  const {topic,data,meta}=result.archive;
  const totalPages=Math.min(MAX_TOPIC_PAGE,Math.max(1,Math.ceil(meta.total/meta.pageSize))),current=meta.page;
  const pages=paginationPages(current,totalPages);
  return <div className="min-w-0 bg-white">
    <header className="bg-navy-500 text-white">
      <LayoutWrapper className="grid min-w-0 gap-5 py-12 md:py-16">
        <Link className="w-fit rounded font-semibold underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4" href="/news">All news</Link>
        <h1 className="m-0 break-words text-heading-1 font-semibold">{topic.name}</h1>
      </LayoutWrapper>
    </header>
    <section aria-label={`Published stories about ${topic.name}`}>
      <LayoutWrapper className="py-10 md:py-16">
        <h2 className="mb-5 text-heading-3 font-semibold text-navy-500">Published stories</h2>
        {data.length ? <div className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {data.map(article=><NewsCard key={article.id} aiAssisted={Boolean(article.aiDisclosure)} title={article.title} href={newsHref(article)}
            date={formatDate(article.publishedAt??article.createdAt)} excerpt={excerptFromArticle(article)}
            imageUrl={article.thumbnailUrl??undefined} imageAlt={article.thumbnailAltText} tag={article.category?.name??"News"}/>)}
        </div>:<div role="status" className="rounded-lg border border-slate-200 p-6 text-body-md text-gray-bodyText">
          {page>1?<><p>No published stories on this page.</p><Link className={pager} href={topicPageHref(topic.slug)}>Back to first page</Link></>:<p>No published stories on this topic yet.</p>}
        </div>}
        {meta.total>MAX_TOPIC_PAGE*meta.pageSize?<p role="status" className="text-caption text-gray-secondaryText">Showing the most recent {MAX_TOPIC_PAGE*meta.pageSize} published stories.</p>:null}
        {totalPages>1?<nav aria-label="Topic pagination" className="mt-8 flex flex-wrap items-center justify-center gap-2">
          {current>1?<Link className={pager} rel="prev" href={topicPageHref(topic.slug,Math.min(current-1,totalPages))}>Previous</Link>:null}
          {pages.map(n=><Link key={n} className={`${pager} ${n===current?"!bg-navy-500 !text-white":""}`} aria-label={`Page ${n}`} aria-current={n===current?"page":undefined} href={topicPageHref(topic.slug,n)}>{n}</Link>)}
          {current<totalPages?<Link className={pager} rel="next" href={topicPageHref(topic.slug,current+1)}>Next</Link>:null}
        </nav>:null}
      </LayoutWrapper>
    </section>
    <SiteFooter/>
  </div>;
}
