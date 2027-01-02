import type { NewsDto, NewsListItemDto } from "@repo/shared-schema";
import type { NewsCardProps } from "@repo/ui";
import { newsArticlePath } from "@repo/shared-schema";
import { excerptFromArticle } from "./newsArchive";

export type HomepageStory = NewsDto | NewsListItemDto;

export type HomepageNews = {
  state: "ready" | "empty" | "error";
  lead: NewsCardProps | null;
  latest: NewsCardProps[];
};

function isLive(story: HomepageStory): boolean {
  return story.publicationStatus === "PUBLISHED" && story.deletedAt === null;
}

function publicationTime(story: HomepageStory): number {
  const time = Date.parse(story.publishedAt ?? story.createdAt);
  return Number.isFinite(time) ? time : 0;
}

function compareStories(a: HomepageStory, b: HomepageStory): number {
  const timeDifference = publicationTime(b) - publicationTime(a);
  if (timeDifference !== 0) return timeDifference;
  const aId = BigInt(a.id);
  const bId = BigInt(b.id);
  return aId === bId ? 0 : aId > bId ? -1 : 1;
}

function asCard(story: HomepageStory): NewsCardProps {
  return {
    tag: story.category?.name ?? "News",
    date: new Intl.DateTimeFormat("en", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(story.publishedAt ?? story.createdAt)),
    title: story.title,
    excerpt: excerptFromArticle(story),
    href: newsArticlePath(story),
    imageUrl: story.thumbnailUrl ?? undefined,
    imageAlt: story.thumbnailAltText ?? null,
    imageCredit: story.thumbnailCredit ?? null,
    ...(story.aiDisclosure?{aiAssisted:true}:{}),
  };
}

/** A valid explicit lead wins; otherwise use newest live story by date, then ID. */
export function resolveHomepageStories(
  requestedLead: HomepageStory | null,
  feed: readonly HomepageStory[],
): { lead: NewsCardProps | null; latest: NewsCardProps[] } {
  const seen = new Set<string>();
  const stories = [...feed]
    .filter(isLive)
    .sort(compareStories)
    .filter((story) => {
      if (seen.has(story.id)) return false;
      seen.add(story.id);
      return true;
    });
  const leadStory = requestedLead && isLive(requestedLead)
    ? requestedLead
    : stories[0] ?? null;
  const latest = stories
    .filter((story) => story.id !== leadStory?.id)
    .slice(0, 3)
    .map(asCard);
  return { lead: leadStory ? asCard(leadStory) : null, latest };
}

type HomepageFetchers = {
  getLead: () => Promise<NewsDto | null>;
  getFeed: () => Promise<readonly NewsListItemDto[]>;
};

/** Feed failure is visible; a failed lead lookup falls back to the live feed. */
export async function loadHomepageNews(fetchers: HomepageFetchers): Promise<HomepageNews> {
  const [leadResult, feedResult] = await Promise.allSettled([
    fetchers.getLead(),
    fetchers.getFeed(),
  ]);
  const lead = leadResult.status === "fulfilled" ? leadResult.value : null;
  const feed = feedResult.status === "fulfilled" ? feedResult.value : [];
  const resolved = resolveHomepageStories(lead, feed);
  if (feedResult.status === "rejected") return { ...resolved, state: "error", latest: [] };
  return { ...resolved, state: resolved.lead ? "ready" : "empty" };
}

/** Never call the optional catalog when visibility is off; catalog errors stay local. */
export async function loadOptionalProducts<T>(
  visible: boolean,
  load: () => Promise<T>,
): Promise<T | null> {
  if (!visible) return null;
  try {
    return await load();
  } catch {
    return null;
  }
}
