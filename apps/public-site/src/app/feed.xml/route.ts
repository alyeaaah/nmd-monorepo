import { getPublicNewsPage } from "@/lib/publicApi";
import { buildRss, RSS_PAGE_SIZE } from "@/lib/rss";
import { SITE_NAME, SITE_URL } from "@/lib/seo";

export const revalidate = 0;

export async function GET() {
  try {
    // Keep the existing tagged upstream fetch so news writes invalidate the
    // same cached data used by the rest of the public site.
    const page = await getPublicNewsPage({
      page: 1,
      pageSize: RSS_PAGE_SIZE,
      sortBy: "publishedAt",
    });
    const xml = buildRss(page, SITE_URL, SITE_NAME);

    return new Response(xml, {
      headers: {
        "Content-Type": "application/rss+xml; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    // Never return an empty or partially-built feed as a successful response.
    return new Response("RSS feed temporarily unavailable.", {
      status: 503,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }
}
