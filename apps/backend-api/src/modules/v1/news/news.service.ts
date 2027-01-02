import { NewsTopicError, resolveTopicAssignments, topicAssignmentRelation, type TopicSnapshot } from "../news-topics/news-topics.service";
import { assignPublicAuthor, authorProfileSelect, liveAuthor, staffAuthor } from "../news-authors/news-authors.service";
import { clearBreakingPlacementForNews } from "./news-breaking.service";
import { carryAiLineage, readAiAssistance, readAiAssistanceByVersions, readAiSourceContext } from "./news-ai-provenance";
import { MediaRegistryError, assertGalleryRevisionReady, assertVideoRevisionReady, indexRevisionMedia, normalizeGalleryForWrite } from "../media/media-registry.service";
import { newsCategoryReferencePredicate } from "../news-categories/news-category-references";
import { deriveNewsExcerpt } from "../../../lib/news-excerpt";
import { readNewsUtc, runNewsUtc, newsDatabaseNow } from "./news-utc";
import { sanitizeRichText, sanitizeStoredRichText, htmlToPlainText } from "../../../lib/rich-text";
import { Prisma } from "../../../generated/prisma/client";
import { decodeStoredRichText, isMeaningfulCoverAltText, newsGallerySchema, newsVideoDraftSchema, newsVideoPublishedSchema, newsAiDisclosure, RESERVED_NEWS_AUTHOR_SLUG, PUBLIC_NEWS_SEARCH_MAX_PAGE, type NewsReviewState } from "@repo/shared-schema";
import { resolveAuthContextForUserId } from "../../../middlewares/require-auth";
import type { SessionClaims } from "../auth/session";
import type {
  CreateNewsRequest,
  NewsAuthorDto, PublicNewsAuthor, PublicNewsAuthorListQuery, PublicNewsTopicListQuery,
  NewsDto,
  NewsListItemDto,
  NewsListQuery,
  NewsReviewSnapshot,
  NewsRevisionPreview,
  NewsHistoryQuery,
  NewsHistoryResponse,
  PublishedCorrection,
  UpdateNewsRequest,
  WithdrawNewsRequest,
  NewsReleaseSchedule, NewsScheduledRelease,
} from "@repo/shared-schema";
import {
  lockNewsCategoryForUpdate,
  newsCategoryId,
  parseNewsCategoryId,
  toNewsCategoryDto,
  toNewsCategoryOptionDto,
} from "../news-categories/news-categories.service";

const revisionInclude = { topics: topicAssignmentRelation, category: true, authorProfile: { select: authorProfileSelect }, decision: { select: { reason: true, aiEvidenceReviewed: true } }, _count: { select: { aiSources: true } } } satisfies Prisma.NewsRevisionInclude;
type Revision = Prisma.NewsRevisionGetPayload<{ include: typeof revisionInclude }>;
const staffInclude = {
  revisions: { orderBy: { version: "desc" }, take: 1, include: revisionInclude },
} satisfies Prisma.NewsInclude;
const publicInclude = { liveRevision: { include: revisionInclude } } satisfies Prisma.NewsInclude;
const staffDetailInclude = { ...staffInclude, ...publicInclude } satisfies Prisma.NewsInclude;

export type NewsModel = Prisma.NewsGetPayload<object> & {
  category: Revision["category"];
  revisionVersion?: number;
  gallery: Prisma.JsonValue;
  video: Prisma.JsonValue;
  thumbnailAltText: string | null;
  thumbnailCredit: string | null;
  reviewState?: NewsReviewState;
  reviewReason?: string | null;
  materialCorrection?: boolean;
  correctionNote?: string | null;
  publishedCorrections?: PublishedCorrection[];
  liveSnapshot?: NewsReviewSnapshot | null;
  aiAssisted?: true;
  aiDisclosure?: typeof newsAiDisclosure;
  authorProfile?: NewsAuthorDto | null;
  publicAuthor?: PublicNewsAuthor;
  topics?: TopicSnapshot[];
};
// Identity and metadata only: neither the legacy news row nor its revision
// content/gallery/decision payload is fetched for a paginated list.
const listStorySelect = {
  id: true, slug: true, publicationStatus: true, publishedAt: true,
  createdAt: true, deletedAt: true,
} satisfies Prisma.NewsSelect;
const listRevisionSelect = {
  version: true, status: true, categoryId: true,
  category: { select: { id: true, slug: true, name: true, status: true } },
  topics: topicAssignmentRelation, title: true, author: true, authorProfile: { select: authorProfileSelect }, thumbnailUrl: true, thumbnailAltText: true,
  thumbnailCredit: true, metaDescription: true, excerpt: true, updatedAt: true,
  _count: { select: { aiSources: true } },
} satisfies Prisma.NewsRevisionSelect;
const staffListSelect = {
  ...listStorySelect,
  revisions: { orderBy: { version: "desc" }, take: 1, select: listRevisionSelect },
} satisfies Prisma.NewsSelect;
const publicListSelect = { ...listStorySelect, liveRevision: { select: listRevisionSelect } } satisfies Prisma.NewsSelect;
type ListStory = Prisma.NewsGetPayload<{ select: typeof listStorySelect }>;
type ListRevision = Prisma.NewsRevisionGetPayload<{ select: typeof listRevisionSelect }>;
export type NewsListRow = ListStory & Omit<ListRevision, "version" | "status" | "excerpt" | "_count" | "authorProfile" | "topics"> & {
  hasGallery?: boolean;
  excerpt: string; revisionVersion?: number; reviewState?: NewsReviewState;
  aiDisclosure?: typeof newsAiDisclosure;
  scheduledRelease?: NewsScheduledRelease;
  authorProfile?: NewsAuthorDto | null;
  publicAuthor?: PublicNewsAuthor;
  topics?: TopicSnapshot[];
};

function projectListStory(story: ListStory, revision: ListRevision, staff = false): NewsListRow {
  const { id, slug, publicationStatus, publishedAt, createdAt, deletedAt } = story;
  const { version, status, excerpt, _count, authorProfile, ...fields } = revision;
  const publicIdentity = staff ? undefined : liveAuthor(authorProfile);
  return {
    id, slug, publicationStatus, publishedAt, createdAt, deletedAt, ...fields,
    ...(staff ? { authorProfile: authorProfile ? staffAuthor(authorProfile) : null } : publicIdentity ? { publicAuthor: publicIdentity } : {}),
    // Degrade to the bounded description during additive rollout, never
    // select or reconstruct the full body on a list request.
    excerpt: excerpt ?? deriveNewsExcerpt(revision.metaDescription, null),
    ...(!staff && _count.aiSources > 0 ? { aiDisclosure: newsAiDisclosure } : {}),
    ...(staff ? { revisionVersion: version, reviewState: status } : {}),
  };
}

function workingListStory(story: Prisma.NewsGetPayload<{ select: typeof staffListSelect }>): NewsListRow {
  const revision = story.revisions[0];
  if (!revision) throw new NewsServiceError(409, "News has no working revision");
  return projectListStory(story, revision, true);
}

function publicListStory(story: Prisma.NewsGetPayload<{ select: typeof publicListSelect }>): NewsListRow | null {
  return story.liveRevision?.status === "APPROVED" ? projectListStory(story, story.liveRevision) : null;
}


function projectRevision(story: Prisma.NewsGetPayload<object>, revision: Revision, staff = false): NewsModel {
  const publicIdentity = staff ? undefined : liveAuthor(revision.authorProfile);
  return {
    ...story,
    category: revision.category,
    categoryId: revision.categoryId,
    title: revision.title,
    author: revision.author,
    topics: revision.topics,
    ...(staff ? { authorProfile: revision.authorProfile ? staffAuthor(revision.authorProfile) : null } : publicIdentity ? { publicAuthor: publicIdentity } : {}),
    thumbnailUrl: revision.thumbnailUrl,
    thumbnailPublicId: revision.thumbnailPublicId,
    content: revision.content,
    metaDescription: revision.metaDescription,
    updatedAt: revision.updatedAt,
    gallery: revision.gallery,
    video: revision.video,
    thumbnailAltText: revision.thumbnailAltText,
    thumbnailCredit: revision.thumbnailCredit,
    materialCorrection: revision.materialCorrection,
    correctionNote: revision.correctionNote,
    ...(revision._count.aiSources>0 ? (staff ? {aiAssisted:true as const} : {aiDisclosure:newsAiDisclosure}) : {}),
    ...(staff ? { revisionVersion: revision.version, reviewState: revision.status, reviewReason: revision.decision?.reason } : {}),
  };
}

function reviewSnapshot(revision: Revision): NewsReviewSnapshot {
  return {
    version: revision.version,
    title: revision.title,
    author: revision.author,
    authorProfile: revision.authorProfile ? staffAuthor(revision.authorProfile) : null,
    topics: revision.topics.map(({slug,name})=>({slug,name})),
    topicIds: revision.topics.map(topic=>topic.topicId),
    category: revision.category ? { id: String(revision.category.id), name: revision.category.name } : null,
    thumbnailUrl: revision.thumbnailUrl,
    thumbnailAltText: revision.thumbnailAltText,
    thumbnailCredit: revision.thumbnailCredit,
    content: revision.content,
    metaDescription: revision.metaDescription,
    materialCorrection: revision.materialCorrection,
    correctionNote: revision.correctionNote,
    gallery: newsGallerySchema.safeParse(revision.gallery).data ?? [],
    video: newsVideoDraftSchema.safeParse(revision.video).data ?? null,
  };
}

function workingStory(story: Prisma.NewsGetPayload<{ include: typeof staffInclude }> & { liveRevision?: Revision | null }): NewsModel {
  const revision = story.revisions[0];
  if (!revision) throw new NewsServiceError(409, "News has no working revision");
  const result = projectRevision(story, revision, true);
  // Only detail/locked mutation reads opt into the approved live snapshot.
  // Never expose private working metadata via publicStory or list projections.
  if ("liveRevision" in story) {
    result.liveSnapshot = story.publicationStatus === "PUBLISHED" && story.liveRevision?.status === "APPROVED" ? reviewSnapshot(story.liveRevision) : null;
  }
  return result;
}

function publicStory(story: Prisma.NewsGetPayload<{ include: typeof publicInclude }>): NewsModel | null {
  return story.liveRevision?.status === "APPROVED"
    ? projectRevision(story, story.liveRevision)
    : null;
}

const DEFAULT_NEWS_LIST_QUERY: NewsListQuery = {
  page: 1,
  pageSize: 20,
  sortBy: "createdAt",
  sortOrder: "desc",
};

export class NewsServiceError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function newsId(id: bigint | number | string | null | undefined) {
  return id == null ? null : id.toString();
}

function categoryId(id: string | null | undefined) {
  return id ? parseNewsCategoryId(id) : null;
}

async function assertCategoryAssignable(
  tx: Prisma.TransactionClient,
  categoryIdValue: string | null | undefined,
) {
  if (!categoryIdValue) return null;

  const category = await lockNewsCategoryForUpdate(tx, categoryIdValue);
  if (!category || !category.status) {
    throw new NewsServiceError(400, "News category not found");
  }

  return category;
}

function newsWhere(query: NewsListQuery) {
  return {
    deletedAt: null,
    ...(query.q
      ? { title: { contains: query.q, mode: Prisma.QueryMode.insensitive } }
      : {}),
    ...(query.categoryId !== undefined
      ? { categoryId: categoryId(query.categoryId) }
      : {}),
    ...(query.publicationStatus !== undefined
      ? { publicationStatus: query.publicationStatus }
      : {}),
    ...(query.createdFrom
      ? { createdAt: { gte: new Date(query.createdFrom) } }
      : {}),
  } satisfies Prisma.NewsWhereInput;
}

// Search only the approved live revision: neither the separate working draft
// nor a mutable news-row summary may leak through public search.
type PublicListQuery = NewsListQuery & { mediaFormat?: "gallery" };

function publicNewsWhere(query: PublicListQuery) {
  const { q: _q, categoryId: category, mediaFormat, ...identity } = query;
  return {
    ...newsWhere(identity),
    publicationStatus: "PUBLISHED",
    liveRevision: { is: {
      status: "APPROVED",
      ...(category !== undefined ? { categoryId: categoryId(category) } : {}),
      ...(mediaFormat === "gallery" ? { gallery: { not: [] } } : {}),
    } },
  } satisfies Prisma.NewsWhereInput;
}

// The revision migration constrains gallery JSON with jsonb_typeof(gallery) = 'array'.
// A single bounded identity query returns only IDs, never photo metadata or draft data.
async function publicGalleryIds(tx: Prisma.TransactionClient, ids: bigint[]) {
  if (!ids.length) return new Set<bigint>();
  const matching = await tx.news.findMany({
    where: { id: { in: ids }, deletedAt: null, publicationStatus: "PUBLISHED",
      liveRevision: { is: { status: "APPROVED", gallery: { not: [] } } } },
    select: { id: true },
  });
  return new Set(matching.map(row => row.id));
}

function newsOrderBy(query: NewsListQuery) {
  const direction = query.sortOrder ?? "desc";
  if (query.sortBy === "title") {
    return [
      { title: direction },
      { id: "asc" },
    ] satisfies Prisma.NewsOrderByWithRelationInput[];
  }
  if (query.sortBy === "publishedAt") {
    return [
      { publishedAt: direction },
      { createdAt: direction },
      { id: direction },
    ] satisfies Prisma.NewsOrderByWithRelationInput[];
  }
  if (query.sortBy === "updatedAt") {
    return [
      { updatedAt: direction },
      { id: direction },
    ] satisfies Prisma.NewsOrderByWithRelationInput[];
  }
  return [
    { createdAt: direction },
    { id: direction },
  ] satisfies Prisma.NewsOrderByWithRelationInput[];
}

async function lockWorkingStory(tx: Prisma.TransactionClient, id: bigint, version?: number) {
  await tx.$queryRaw`SELECT id FROM public.news WHERE id = ${id} FOR UPDATE`;
  const story = await tx.news.findFirst({ where: { id, deletedAt: null }, include: staffDetailInclude });
  if (!story || version === undefined || story.revisions[0]?.version !== version) {
    throw new NewsServiceError(409, "News changed; reload the working revision and retry");
  }
  return workingStory(story);
}

async function cancelPendingSchedules(tx: Prisma.TransactionClient, newsId: bigint, code: string, actorId?: string) {
  await tx.newsScheduledRelease.updateMany({
    where: { newsId, state: "PENDING" },
    data: { state: "CANCELLED", finishedAt: await newsDatabaseNow(tx), resultCode: code, cancelledBy: actorId ?? null },
  });
}

function scheduledDto(job: Prisma.NewsScheduledReleaseGetPayload<object>, approvingEditor: string | null): NewsScheduledRelease {
  return { id: job.id, newsId: String(job.newsId), version: job.version,
    scheduledFor: job.scheduledFor.toISOString(), sourceTimeZone: job.sourceTimeZone,
    state: job.state, attempts: job.attempts, approvingEditor, approvedAt: job.approvedAt.toISOString(), finishedAt: job.finishedAt?.toISOString() ?? null,
    resultCode: job.resultCode };
}

async function lockSchedule(tx: Prisma.TransactionClient, jobId: string, newsId: bigint) {
  await tx.$queryRaw`SELECT id FROM public.news_scheduled_releases WHERE id=${jobId}::uuid AND news_id=${newsId} FOR UPDATE`;
  return tx.newsScheduledRelease.findUnique({ where: { id: jobId } });
}

async function releaseApprovedRevision(tx: Prisma.TransactionClient, current: NewsModel, version: number,
  releaseAt: Date, actorId: string | null, actorKind: "HUMAN_REVIEWER" | "SCHEDULER") {
  await tx.newsPublicationEvent.create({ data: {
    newsId: current.id, version,
    kind: current.publishedAt && current.publicationStatus === "DRAFT" ? "REPUBLISHED" : "RELEASED",
    actorKind, actorId, occurredAt: releaseAt,
  } });
  const revision = await tx.newsRevision.update({
    where: { newsId_version: { newsId: current.id, version } },
    data: { status: "APPROVED", excerpt: deriveNewsExcerpt(current.metaDescription, current.content), updatedAt: releaseAt },
    include: revisionInclude,
  });
  const story = await tx.news.update({
    where: { id: current.id },
    data: { publicationStatus: "PUBLISHED", liveRevisionVersion: version, publishedAt: current.publishedAt ?? releaseAt },
  });
  return { ...projectRevision(story, revision, true), liveSnapshot: reviewSnapshot(revision) };
}

export function toNewsDto(news: NewsModel): NewsDto {
  return {
    id: newsId(news.id) ?? "",
    ...(news.aiDisclosure?{aiDisclosure:news.aiDisclosure}:{}),
    ...(news.aiAssisted?{aiAssisted:true as const}:{}),
    ...(news.revisionVersion !== undefined ? { revisionVersion: news.revisionVersion, ...(news.liveSnapshot !== undefined ? { liveSnapshot: news.liveSnapshot } : {}) } : {}),
    categoryId: newsCategoryId(news.categoryId),
    category: news.category ? toNewsCategoryDto(news.category) : null,
    title: news.title,
    author: news.author ?? null,
    ...(news.authorProfile !== undefined ? { authorProfile: news.authorProfile } : {}),
    ...(news.publicAuthor ? { publicAuthor: news.publicAuthor } : {}),
    topics: (news.topics ?? []).map(({slug,name})=>({slug,name})),
    ...(news.revisionVersion !== undefined ? { topicIds:(news.topics ?? []).map(topic=>topic.topicId) } : {}),
    thumbnailUrl: news.thumbnailUrl ?? null,
    thumbnailAltText: news.thumbnailAltText,
    thumbnailCredit: news.thumbnailCredit,
    gallery: (newsGallerySchema.safeParse(news.gallery).data ?? []).map(photo => {
      if (news.revisionVersion !== undefined) return photo;
      const { assetId: _assetId, ...publicPhoto } = photo;
      return publicPhoto;
    }),
    video: (news.revisionVersion !== undefined ? newsVideoDraftSchema : newsVideoPublishedSchema).safeParse(news.video).data ?? null,
    ...(news.reviewState ? { reviewState: news.reviewState, reviewReason: news.reviewReason } : {}),
    thumbnailPublicId: news.thumbnailPublicId ?? null,
    content: news.content ?? null,
    metaDescription: news.metaDescription ?? null,
    materialCorrection: news.materialCorrection ?? false,
    correctionNote: news.correctionNote ?? null,
    ...(news.publishedCorrections !== undefined ? { publishedCorrections: news.publishedCorrections } : {}),
    slug: news.slug ?? null,
    publicationStatus: news.publicationStatus,
    publishedAt: news.publishedAt?.toISOString() ?? null,
    createdAt: news.createdAt.toISOString(),
    updatedAt: news.updatedAt.toISOString(),
    deletedAt: news.deletedAt?.toISOString() ?? null,
  };
}

export function toNewsListItemDto(news: NewsListRow): NewsListItemDto {
  return {
    ...(news.hasGallery !== undefined ? { hasGallery: news.hasGallery } : {}),
    id: newsId(news.id) ?? "",
    ...(news.aiDisclosure?{aiDisclosure:news.aiDisclosure}:{}),
    ...(news.revisionVersion !== undefined ? { revisionVersion: news.revisionVersion } : {}),
    categoryId: newsCategoryId(news.categoryId),
    category: news.category ? toNewsCategoryOptionDto(news.category) : null,
    ...(news.reviewState ? { reviewState: news.reviewState } : {}),
    ...(news.scheduledRelease ? { scheduledRelease: news.scheduledRelease } : {}),
    title: news.title,
    author: news.author ?? null,
    ...(news.authorProfile !== undefined ? { authorProfile: news.authorProfile } : {}),
    ...(news.publicAuthor ? { publicAuthor: news.publicAuthor } : {}),
    topics: (news.topics ?? []).map(({slug,name})=>({slug,name})),
    ...(news.revisionVersion !== undefined ? { topicIds:(news.topics ?? []).map(topic=>topic.topicId) } : {}),
    excerpt: news.excerpt,
    thumbnailUrl: news.thumbnailUrl ?? null,
    thumbnailAltText: news.thumbnailAltText ?? null,
    thumbnailCredit: news.thumbnailCredit,
    metaDescription: news.metaDescription ?? null,
    slug: news.slug ?? null,
    publicationStatus: news.publicationStatus,
    publishedAt: news.publishedAt?.toISOString() ?? null,
    createdAt: news.createdAt.toISOString(),
    updatedAt: news.updatedAt.toISOString(),
    deletedAt: news.deletedAt?.toISOString() ?? null,
  };
}

/** Shared locked write path for normal edits and explicit AI suggestion apply.
 * This function never modifies published status or live revision pointer. */
export async function updateNewsInTransaction(tx:Prisma.TransactionClient,id:bigint,input:UpdateNewsRequest,
  authorUserId?:string,expectedPublicationStatus?:NewsModel["publicationStatus"]):Promise<NewsModel> {
  // Never interpret a legacy draft-save field as permission to alter the
  // live story. Explicit human review/withdraw endpoints own visibility.
  if (input.publicationStatus !== undefined) {
    throw new NewsServiceError(403, input.publicationStatus === "PUBLISHED"
      ? "Publication requires human review" : "Use the explicit withdrawal action; draft saves do not change publication status");
  }
  const current = await lockWorkingStory(tx, id, input.expectedRevisionVersion);
  if (expectedPublicationStatus!==undefined && current.publicationStatus !== expectedPublicationStatus) {
    throw new NewsServiceError(409, "Publication changed; reload and retry");
  }
  // A new proposal after approval starts with a clean correction marker.
  // While editing/resubmitting a private proposal, retain its flag and note
  // unless the author deliberately changes them. Public prior notices have
  // their own release-event history, not copied into new corrections.
  const inherit = current.reviewState !== "APPROVED";
  const materialCorrection = input.materialCorrection ?? (inherit && current.materialCorrection === true);
  const suppliedNote = input.correctionNote === undefined ? undefined : input.correctionNote?.trim() || null;
  const correctionNote = materialCorrection
    ? (suppliedNote === undefined ? (inherit ? current.correctionNote ?? null : null) : suppliedNote)
    : null;
  if (!materialCorrection && suppliedNote) throw new NewsServiceError(400, "Mark the proposal as a material correction before adding its public note");
  if (materialCorrection && !current.publishedAt) throw new NewsServiceError(400, "Material corrections apply only to previously published news");
  const effectiveCategory = input.categoryId === undefined ? current.categoryId : categoryId(input.categoryId);
  // An edit that retains the current category must also acquire the
  // lock; no new working revision may reference a retired section.
  await assertCategoryAssignable(tx, effectiveCategory === null ? null : String(effectiveCategory));
  const thumbnailUrl = input.thumbnailUrl === undefined ? current.thumbnailUrl : input.thumbnailUrl;
  const urlChanged = thumbnailUrl !== current.thumbnailUrl;
  const thumbnailPublicId = thumbnailUrl === null ? null :
    input.thumbnailPublicId === undefined ? (urlChanged ? null : current.thumbnailPublicId) : input.thumbnailPublicId;
  const coverChanged = urlChanged || thumbnailPublicId !== current.thumbnailPublicId;
  // Preserve an omitted gallery, including historic unresolved snapshots. Explicit replacement must be verified.
  const gallery = input.gallery === undefined ? (Array.isArray(current.gallery) ? current.gallery : []) : await normalizeGalleryForWrite(tx,input.gallery);
  const video = input.video === undefined ? current.video : input.video;
  const nextContent = input.content === undefined ? current.content : sanitizeStoredRichText(input.content);
  const nextDescription = input.metaDescription === undefined ? current.metaDescription : input.metaDescription;
  const oldAuthorId = current.authorProfile?.id ?? null;
  const nextAuthorId = input.authorProfileId === undefined ? oldAuthorId : input.authorProfileId;
  // Reusing an already linked identity preserves the approved/working snapshot.
  // Explicitly selecting another active record snapshots its current name;
  // explicitly clearing the link allows a free-text byline without guessing.
  const nextAuthor = nextAuthorId && nextAuthorId !== oldAuthorId
    ? (await assignPublicAuthor(tx, nextAuthorId)).displayName
    : nextAuthorId ? current.author : input.author === undefined ? current.author : input.author;

  const topics=await resolveTopicAssignments(tx,input.topicIds??current.topics?.map(topic=>topic.topicId)??[]);
  await cancelPendingSchedules(tx, id, "superseded", authorUserId);
  const revision = await tx.newsRevision.create({
    data: {
      newsId: id,
      version: current.revisionVersion! + 1,
      gallery,
      video: video === null ? Prisma.DbNull : video as Prisma.InputJsonValue,
      thumbnailAltText: input.thumbnailAltText === undefined ? (coverChanged ? null : current.thumbnailAltText) : input.thumbnailAltText,
      thumbnailCredit: input.thumbnailCredit === undefined ? (coverChanged ? null : current.thumbnailCredit) : input.thumbnailCredit,
      authorUserId,
      categoryId: effectiveCategory,
      title: input.title ?? current.title,
      author: nextAuthor,
      authorProfileId: nextAuthorId,
      topics: {createMany:{data:topics}},
      thumbnailUrl,
      thumbnailPublicId,
      content: nextContent,
      metaDescription: nextDescription,
      excerpt: deriveNewsExcerpt(nextDescription, nextContent),
      materialCorrection, correctionNote,
    },
    include: revisionInclude,
  });
  await indexRevisionMedia(tx,revision);
  await carryAiLineage(tx,id,current.revisionVersion!,revision.version);
  if (current.publishedAt) await recordPublicationEvent(tx, id, revision.version, "CORRECTION", authorUserId);
  return {...projectRevision(current, revision, true),...(current.aiAssisted?{aiAssisted:true as const}:{})};
}

export const newsService = {
  async getHomepageLead(): Promise<NewsModel | null> {
    return readNewsUtc(async tx => {
      const lead = await tx.homepageLead.findUnique({
        where: { id: 1 },
        include: { news: { include: publicInclude } },
      });
      const story = lead?.news;
      if (!story || story.deletedAt !== null || story.publicationStatus !== "PUBLISHED") return null;
      return publicStory(story);
    });
  },

  async setHomepageLead(id: string | null, session: SessionClaims): Promise<NewsModel | null> {
    return runNewsUtc(async (tx) => {
      let targetId: bigint | null = null;
      if (id !== null) {
        targetId = BigInt(id);
        await tx.$queryRaw`SELECT id FROM public.news WHERE id = ${targetId} FOR UPDATE`;
        const eligible = await tx.news.findFirst({
          where: {
            id: targetId,
            deletedAt: null,
            publicationStatus: "PUBLISHED",
            liveRevision: { is: { status: "APPROVED" } },
          },
          select: { id: true },
        });
        if (!eligible) throw new NewsServiceError(409, "Homepage lead must be a live, approved news story");
      }

      await tx.$queryRaw`SELECT epoch FROM public.authz_state WHERE id = 1 FOR SHARE`;
      const auth = await resolveAuthContextForUserId(session.userId, tx);
      if (!session.interactive || !auth?.staffEligible || auth.user.tokenVersion !== session.ver ||
          !["credentials", "google"].includes(auth.user.authProvider) ||
          !auth.permissions.includes("news.publish")) {
        throw new NewsServiceError(403, "An eligible human publishing editor is required");
      }

      if (targetId === null) {
        await tx.homepageLead.deleteMany({ where: { id: 1 } });
        return null;
      }
      await tx.homepageLead.upsert({
        where: { id: 1 },
        create: { id: 1, newsId: targetId },
        update: { newsId: targetId },
      });
      const selected = await tx.news.findUnique({
        where: { id: targetId },
        include: publicInclude,
      });
      return selected ? publicStory(selected) : null;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  },

  async findPage(query: NewsListQuery = DEFAULT_NEWS_LIST_QUERY) {
    const normalizedQuery = { ...DEFAULT_NEWS_LIST_QUERY, ...query };
    const { q, categoryId: category, publicationStatus, createdFrom, sortBy } = normalizedQuery;
    const filters = [Prisma.sql`n.deleted_at IS NULL`];
    if (q) filters.push(Prisma.sql`strpos(lower(r.title), lower(${q})) > 0`);
    if (category !== undefined) filters.push(newsCategoryReferencePredicate(parseNewsCategoryId(category)));
    if (publicationStatus) filters.push(Prisma.sql`n.publication_status::text = ${publicationStatus}`);
    if (createdFrom) filters.push(Prisma.sql`n.created_at >= ${new Date(createdFrom)}`);
    const direction = normalizedQuery.sortOrder === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const sort = sortBy === "title" ? Prisma.sql`r.title` :
      sortBy === "updatedAt" ? Prisma.sql`r.updated_at` :
      sortBy === "publishedAt" ? Prisma.sql`n.published_at` : Prisma.sql`n.created_at`;
    return readNewsUtc(async (tx) => {
      const offset = (normalizedQuery.page - 1) * normalizedQuery.pageSize;
      const [{ ids, total, counts }] = await tx.$queryRaw<{ ids: bigint[]; total: bigint; counts: Partial<Record<NewsReviewState, number>> }[]>`
        WITH matching AS (
          SELECT n.id, ${sort} AS sort_value, r.status FROM public.news n
          JOIN LATERAL (
            SELECT title, category_id, updated_at, status FROM public.news_revisions
            WHERE news_id = n.id ORDER BY version DESC LIMIT 1
          ) r ON true
          WHERE ${Prisma.join(filters, " AND ")}
        ), filtered AS (
          SELECT * FROM matching
          ${normalizedQuery.reviewState ? Prisma.sql`WHERE status::text = ${normalizedQuery.reviewState}` : Prisma.empty}
        )
        SELECT ARRAY(SELECT id FROM filtered ORDER BY sort_value ${direction}, id ASC
          LIMIT ${normalizedQuery.pageSize} OFFSET ${offset}) AS ids,
          (SELECT count(*) FROM filtered) AS total,
          COALESCE((SELECT jsonb_object_agg(status, size) FROM (
            SELECT status, count(*) AS size FROM matching GROUP BY status
          ) state_counts), '{}'::jsonb) AS counts
      `;
      const rows = await tx.news.findMany({ where: { id: { in: ids } }, select: staffListSelect });
      const pending = await tx.newsScheduledRelease.findMany({ where: { newsId: { in: ids }, state: "PENDING" } });
      const approvers = new Map((await tx.user.findMany({
        where: { id: { in: [...new Set(pending.map(job => job.approvedActorId))] } },
        select: { id: true, name: true },
      })).map(user => [user.id, user.name]));
      const schedules = new Map(pending.map(job => [job.newsId, scheduledDto(job, approvers.get(job.approvedActorId) ?? null)]));
      const byId = new Map(rows.map(row => {
        const item = workingListStory(row);
        const schedule = schedules.get(row.id);
        return [row.id, { ...item, ...(schedule?.version === item.revisionVersion ? { scheduledRelease: schedule } : {}) }] as const;
      }));
      return {
        news: ids.map(id => byId.get(id)!),
        total: Number(total),
        reviewCounts: { DRAFT: 0, SUBMITTED: 0, RETURNED: 0, APPROVED: 0, ...counts },
      };
    }, { isolationLevel: "RepeatableRead" });
  },

  async findPublicAuthorProfiles(query: PublicNewsAuthorListQuery) {
    // No non-public identities or staff identifiers in either the array or count.
    const where = { isPublic: true, slug: { not: RESERVED_NEWS_AUTHOR_SLUG } };
    return readNewsUtc(async tx => {
      const rows = await tx.newsAuthorProfile.findMany({
        where, select: authorProfileSelect, orderBy: { slug: "asc" },
        skip: (query.page - 1)*query.pageSize, take: query.pageSize,
      });
      const total = await tx.newsAuthorProfile.count({ where });
      return { data: rows.flatMap(row=>{const author=liveAuthor(row);return author?[author]:[];}),
        meta: { page: query.page, pageSize: query.pageSize, total } };
    }, {isolationLevel:"RepeatableRead"});
  },

  async findPublicAuthorProfile(slug: string) {
    if (slug === RESERVED_NEWS_AUTHOR_SLUG) return null;
    return readNewsUtc(async tx => {
      const row = await tx.newsAuthorProfile.findUnique({ where:{slug},select:authorProfileSelect });
      return row ? liveAuthor(row) ?? null : null;
    });
  },

  async findPublicAuthorArchive(slug: string, query: PublicNewsAuthorListQuery) {
    if (slug === RESERVED_NEWS_AUTHOR_SLUG) return null;
    return readNewsUtc(async tx => {
      // Same snapshot for active identity, approved live revisions and totals.
      const profile = await tx.newsAuthorProfile.findUnique({ where:{slug}, select:authorProfileSelect });
      const author = profile ? liveAuthor(profile) : undefined;
      if (!profile || !author) return null;
      const where:Prisma.NewsWhereInput = { AND: [publicNewsWhere(DEFAULT_NEWS_LIST_QUERY),
        { liveRevision: { is: { authorProfileId: profile.id, status: "APPROVED" } } }] };
      const rows = await tx.news.findMany({ where, select: publicListSelect,
        orderBy: newsOrderBy({ ...DEFAULT_NEWS_LIST_QUERY, sortBy:"publishedAt", sortOrder:"desc" }),
        skip: (query.page-1)*query.pageSize,take:query.pageSize });
      const total = await tx.news.count({ where });
      return { author, data: rows.flatMap(row=>{const story=publicListStory(row);return story?[toNewsListItemDto(story)]:[];}),
        meta:{page:query.page,pageSize:query.pageSize,total} };
    }, {isolationLevel:"RepeatableRead"});
  },

  async findPublicTopics(query:PublicNewsTopicListQuery) {
    return readNewsUtc(async tx=>{
      const where={isActive:true};
      const data=await tx.newsTopic.findMany({where,select:{slug:true,name:true},orderBy:{slug:"asc"},
        skip:(query.page-1)*query.pageSize,take:query.pageSize});
      const total=await tx.newsTopic.count({where});
      return {data,meta:{page:query.page,pageSize:query.pageSize,total}};
    },{isolationLevel:"RepeatableRead"});
  },

  async findActiveTopicSlugs(slugs:readonly string[]) {
    if(slugs.length===0)return [];
    return readNewsUtc(async tx=>{
      const rows=await tx.newsTopic.findMany({where:{isActive:true,slug:{in:[...new Set(slugs)]}},select:{slug:true},orderBy:{slug:"asc"}});
      return rows.map(row=>row.slug);
    });
  },

  async findPublicTopicArchive(slug:string,query:PublicNewsTopicListQuery) {
    return readNewsUtc(async tx=>{
      const topic=await tx.newsTopic.findUnique({where:{slug},select:{id:true,slug:true,name:true,isActive:true}});
      if(!topic?.isActive)return null;
      // Relation existence is a semi-join: one row per story, never one
      // per associated tag. Count and rows use the same approved snapshot.
      const where:Prisma.NewsWhereInput={AND:[publicNewsWhere(DEFAULT_NEWS_LIST_QUERY),
        {liveRevision:{is:{status:"APPROVED",topics:{some:{topicId:topic.id}}}}}]};
      const rows=await tx.news.findMany({where,select:publicListSelect,
        orderBy:newsOrderBy({...DEFAULT_NEWS_LIST_QUERY,sortBy:"publishedAt",sortOrder:"desc"}),
        skip:(query.page-1)*query.pageSize,take:query.pageSize});
      const total=await tx.news.count({where});
      return {topic:{slug:topic.slug,name:topic.name},data:rows.flatMap(row=>{
        const story=publicListStory(row);return story?[toNewsListItemDto(story)]:[];
      }),meta:{page:query.page,pageSize:query.pageSize,total}};
    },{isolationLevel:"RepeatableRead"});
  },

  async findPublicSearchPage(query:NewsListQuery):Promise<{news:NewsListRow[];total:number}> {
    if(!query.q)throw new NewsServiceError(400,"Search terms are required");
    if(query.page>PUBLIC_NEWS_SEARCH_MAX_PAGE)throw new NewsServiceError(400,"Search pages are limited to 10000");
    const direction=query.sortOrder==="asc"?Prisma.sql`ASC`:Prisma.sql`DESC`;
    // All ordering fragments come from a closed enum, never user SQL.
    const order=query.sortBy==="title"?Prisma.sql`n.title ${direction},n.id ASC`:
      query.sortBy==="updatedAt"?Prisma.sql`n.updated_at ${direction},n.id ASC`:
      query.sortBy==="publishedAt"?Prisma.sql`n.published_at ${direction},n.created_at ${direction},n.id ${direction}`:
      Prisma.sql`n.created_at ${direction},n.id ASC`;
    const category=query.categoryId===undefined?Prisma.empty:Prisma.sql`AND r.category_id=${categoryId(query.categoryId)}`;
    const created=query.createdFrom?Prisma.sql`AND n.created_at>=${new Date(query.createdFrom)}`:Prisma.empty;
    const offset=(query.page-1)*query.pageSize;
    return readNewsUtc(async tx=>{
      // Plain terms are AND-matched. PostgreSQL web-search punctuation can
      // introduce NOT-only scans; use plainto_tsquery with bounded input and
      // treat an empty lexical query as no matches. SQL is parameterized.
      const [{ids,total}]=await tx.$queryRaw<Array<{ids:bigint[];total:bigint}>>`
        WITH search_query AS (SELECT plainto_tsquery('pg_catalog.simple',public.nmdc_search_fold(${query.q})) AS terms),
        matching AS (
          SELECT n.id,r.title,r.updated_at,n.published_at,n.created_at
          FROM public.news_public_search s
          JOIN public.news n ON n.id=s.news_id AND n.live_revision_version=s.version
          JOIN public.news_revisions r ON r.news_id=s.news_id AND r.version=s.version
          CROSS JOIN search_query q
          WHERE n.deleted_at IS NULL AND n.publication_status='PUBLISHED' AND r.status='APPROVED'
            AND numnode(q.terms)>0 AND s.document@@q.terms
            ${category} ${created}
        )
        SELECT ARRAY(SELECT n.id FROM matching n
          ORDER BY ${order} LIMIT ${query.pageSize} OFFSET ${offset}) AS ids,
          (SELECT count(*) FROM matching) AS total
      `;
      const rows=await tx.news.findMany({where:{id:{in:ids}},select:publicListSelect});
      const byId=new Map(rows.flatMap(row=>{const item=publicListStory(row);return item?[[row.id,item] as const]:[];}));
      const galleryIds = await publicGalleryIds(tx, ids);
      return {news:ids.flatMap(id=>{const item=byId.get(id);return item?[{...item,hasGallery:galleryIds.has(id)}]:[];}),total:Number(total)};
    },{isolationLevel:"RepeatableRead"});
  },

  async findPublicPage(
    query: PublicListQuery = DEFAULT_NEWS_LIST_QUERY,
  ): Promise<{ news: NewsListRow[]; total: number }> {
    const normalizedQuery = { ...DEFAULT_NEWS_LIST_QUERY, ...query };
    if(normalizedQuery.q && normalizedQuery.mediaFormat) throw new NewsServiceError(400,"Search and media format cannot be combined");
    if(normalizedQuery.q)return newsService.findPublicSearchPage(normalizedQuery);
    const where = publicNewsWhere(normalizedQuery);

    return readNewsUtc(async tx => {
      const news = await tx.news.findMany({
        where,
        select: publicListSelect,
        orderBy: normalizedQuery.sortBy === "title"
          ? [{ liveRevision: { title: normalizedQuery.sortOrder } }, { id: "asc" }]
          : normalizedQuery.sortBy === "updatedAt"
            ? [{ liveRevision: { updatedAt: normalizedQuery.sortOrder } }, { id: "asc" }]
            : newsOrderBy(normalizedQuery),
        skip: (normalizedQuery.page - 1) * normalizedQuery.pageSize,
        take: normalizedQuery.pageSize,
      });
      const total = await tx.news.count({ where });
      const rows = news.map(publicListStory).filter((story) => story !== null);
      // Bounded identity-only query: never fetch gallery JSON into the list payload.
      const galleryIds = normalizedQuery.mediaFormat === "gallery" ? new Set(rows.map(row=>row.id)) : await publicGalleryIds(tx, rows.map(row=>row.id));
      return { news: rows.map(row=>({...row,hasGallery:galleryIds.has(row.id)})), total };
    }, { isolationLevel: "RepeatableRead" });
  },

  /** The anchor is resolved inside this story and ordering uses the database's
   * full timestamp precision, not the millisecond precision of a JS Date. */
  async history(id: string, query: NewsHistoryQuery): Promise<NewsHistoryResponse | null> {
    return readNewsUtc(async tx => {
      const newsId = BigInt(id);
      if (!await tx.news.findFirst({ where: { id: newsId, deletedAt: null }, select: { id: true } })) return null;
      const cursor = query.cursor ? BigInt(query.cursor) : undefined;
      if (cursor !== undefined && !await tx.newsPublicationEvent.findFirst({
        where: { id: cursor, newsId }, select: { id: true },
      })) throw new NewsServiceError(400, "Invalid history cursor for this story");
      const rows = await tx.newsPublicationEvent.findMany({
        where: { newsId },
        orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
        ...(cursor === undefined ? {} : { cursor: { id: cursor }, skip: 1 }),
        take: query.limit + 1,
      });
      const page = rows.slice(0, query.limit);
      const provenance=await readAiAssistanceByVersions(tx,newsId,[...new Set(page.map(row=>row.version))]);
      const decisions=new Map((await tx.newsReviewDecision.findMany({where:{newsId,version:{in:[...new Set(page.map(row=>row.version))]}},select:{version:true,aiEvidenceReviewed:true}})).map(row=>[row.version,row.aiEvidenceReviewed]));
      const actorIds = [...new Set(page.flatMap(row => row.actorId ? [row.actorId] : []))];
      const actors = new Map((await tx.user.findMany({
        where: { id: { in: actorIds } }, select: { id: true, name: true },
      })).map(actor => [actor.id, actor.name]));
      return {
        data: page.map(row => ({
          id: String(row.id), version: row.version, kind: row.kind,
          actorKind: row.actorKind, actorId: row.actorId,
          actorName: row.actorId ? actors.get(row.actorId) ?? null : null,
          occurredAt: row.occurredAt.toISOString(), feedback: row.feedback,
          ...(row.aiGenerationId?{aiGenerationId:row.aiGenerationId}:provenance.has(row.version)?{aiAssistance:provenance.get(row.version)}:{}),
          ...(row.kind==="APPROVED"&&decisions.has(row.version)?{aiEvidenceReviewed:decisions.get(row.version)}:{}),
        })),
        nextCursor: rows.length > query.limit ? String(page[page.length - 1].id) : null,
      };
    }, { isolationLevel: "RepeatableRead" });
  },

  /** Exact persisted revision; never falls back to the working/live copy. */
  async previewRevision(id: string, version: number): Promise<NewsRevisionPreview | null> {
    return readNewsUtc(async tx=>{
    const revision = await tx.newsRevision.findFirst({
      where: { newsId: BigInt(id), version, news: { deletedAt: null } },
      include: revisionInclude,
    });
    if (!revision) return null;
    const submission=await tx.newsPublicationEvent.findFirst({where:{newsId:revision.newsId,version,kind:"SUBMITTED"},select:{actorId:true,occurredAt:true}});
    const reporter=submission?.actorId?await tx.user.findUnique({where:{id:submission.actorId},select:{name:true}}):null;
    return {
      ...reviewSnapshot(revision),
      newsId: String(revision.newsId),
      aiAssistance: await readAiAssistance(tx,revision.newsId,revision.version),
      aiSourceContext: await readAiSourceContext(tx,revision.newsId,revision.version),
      submittedBy:submission?{id:submission.actorId,name:reporter?.name??null,at:submission.occurredAt.toISOString()}:null,
      reviewState: revision.status,
      createdAt: revision.createdAt.toISOString(),
      updatedAt: revision.updatedAt.toISOString(),
      // Re-sanitize even historic rows, and return decoded renderable HTML.
      content: revision.content === null ? null : sanitizeRichText(decodeStoredRichText(revision.content)),
    };
    },{isolationLevel:"RepeatableRead"});
  },

  async findById(id: string): Promise<NewsModel | null> {
    return readNewsUtc(async tx => {
      const story = await tx.news.findFirst({
        where: { id: parseNewsCategoryId(id), deletedAt: null },
        include: staffDetailInclude,
      });
      return story ? workingStory(story) : null;
    });
  },

  async findPublicById(id: string): Promise<NewsModel | null> {
    return findPublicDetail({ id: parseNewsCategoryId(id) });
  },

  async findPublicBySlug(slug: string): Promise<NewsModel | null> {
    if (/^\d+$/.test(slug)) return null;
    return findPublicDetail({ slug });
  },

  async create(input: CreateNewsRequest, authorUserId?: string): Promise<NewsModel> {
    if (input.publicationStatus === "PUBLISHED") {
      throw new NewsServiceError(403, "Publication requires human review");
    }
    if (input.materialCorrection || input.correctionNote?.trim()) {
      throw new NewsServiceError(400, "Material corrections apply only to previously published news");
    }
    return runNewsUtc(
      async (tx) => {
        await assertCategoryAssignable(tx, input.categoryId);
        const slug = await uniqueNewsSlug(tx, input.slug ?? input.title);
        const profile = input.authorProfileId ? await assignPublicAuthor(tx, input.authorProfileId) : null;
        const topics=await resolveTopicAssignments(tx,input.topicIds??[]);
        const content = {
          title: input.title,
          author: profile ? profile.displayName : input.author ?? null,
          thumbnailUrl: input.thumbnailUrl ?? null,
          thumbnailPublicId: input.thumbnailPublicId ?? null,
          content: sanitizeStoredRichText(input.content ?? null),
          metaDescription: input.metaDescription ?? null,
        };
        const category = categoryId(input.categoryId);
        const gallery = await normalizeGalleryForWrite(tx,input.gallery ?? []);
        const story = await tx.news.create({
          data: {
            ...content,
            categoryId: category,
            slug,
            revisions: { create: {
              ...content, excerpt: deriveNewsExcerpt(content.metaDescription, content.content), version: 1, authorUserId, categoryId: category,
              authorProfileId: profile?.id ?? null,
              topics: {createMany:{data:topics}},
              thumbnailAltText: input.thumbnailAltText ?? null, thumbnailCredit: input.thumbnailCredit ?? null, gallery,
              video: input.video == null ? Prisma.DbNull : input.video,
            } },
          },
          include: staffInclude,
        });
        await indexRevisionMedia(tx,story.revisions[0]);
        return workingStory(story);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  async update(news: NewsModel, input: UpdateNewsRequest, authorUserId?: string): Promise<NewsModel> {
    return runNewsUtc(tx=>updateNewsInTransaction(tx,news.id,input,authorUserId,news.publicationStatus));
  },

  async withdraw(id: bigint, target: WithdrawNewsRequest, session: SessionClaims): Promise<NewsModel> {
    if (BigInt(target.newsId) !== id) throw new NewsServiceError(409, "Withdrawal belongs to a different story");
    return runNewsUtc(async tx => {
      const current = await lockWorkingStory(tx, id, target.expectedRevisionVersion);
      if (current.publicationStatus !== "PUBLISHED" || current.liveRevisionVersion !== target.expectedLiveRevisionVersion ||
          current.liveSnapshot?.version !== target.expectedLiveRevisionVersion) {
        throw new NewsServiceError(409, "The live revision changed or is no longer public; reload and retry");
      }
      // Same lock ordering as lead selection and review. Recheck grants and
      // token epoch in the transaction, not only cached request middleware.
      await tx.$queryRaw`SELECT epoch FROM public.authz_state WHERE id = 1 FOR SHARE`;
      const auth = await resolveAuthContextForUserId(session.userId, tx);
      if (!session.interactive || !auth?.staffEligible || auth.user.tokenVersion !== session.ver ||
          !["credentials", "google"].includes(auth.user.authProvider) ||
          !auth.permissions.includes("news.update") || !auth.permissions.includes("news.publish")) {
        throw new NewsServiceError(403, "An eligible human publishing editor is required");
      }
      await cancelPendingSchedules(tx, id, "withdrawn", auth.user.id);
      const preserveProposal = current.reviewState !== "APPROVED";
      // Copy the latest saved WORKING revision, not the old public body.
      // A new private DRAFT version invalidates previously queued approvals
      // and preserves all prior versions and reviewer feedback in history.
      const draft = await tx.newsRevision.create({
        data: {
          newsId: id, version: target.expectedRevisionVersion + 1, authorUserId: auth.user.id,
          title: current.title, author: current.author, categoryId: current.categoryId,
          authorProfileId: current.authorProfile?.id??null,
          // Withdrawal is always allowed; preserve private historic tags even if retired.
          topics: {createMany:{data:current.topics??[]}},
          thumbnailUrl: current.thumbnailUrl, thumbnailAltText: current.thumbnailAltText,
          thumbnailCredit: current.thumbnailCredit,
          thumbnailPublicId: current.thumbnailPublicId, content: current.content,
          metaDescription: current.metaDescription,
          excerpt: deriveNewsExcerpt(current.metaDescription, current.content),
          gallery: Array.isArray(current.gallery) ? current.gallery : [],
          video: current.video === null ? Prisma.DbNull : current.video as Prisma.InputJsonValue,
          materialCorrection: preserveProposal && current.materialCorrection === true,
          correctionNote: preserveProposal && current.materialCorrection ? current.correctionNote ?? null : null,
        },
        include: revisionInclude,
      });
      await indexRevisionMedia(tx,draft);
      await carryAiLineage(tx,id,target.expectedRevisionVersion,draft.version);
      await recordPublicationEvent(tx, id, target.expectedLiveRevisionVersion, "WITHDRAWN", auth.user.id);
      const withdrawn = await tx.news.update({
        where: { id },
        data: { publicationStatus: "DRAFT", liveRevisionVersion: null },
      });
      // Do not silently restore this explicit placement on republication.
      // Delete only this story's selection, never a competing current lead.
      await tx.homepageLead.deleteMany({ where: { newsId: id } });
      await clearBreakingPlacementForNews(tx, id);
      return { ...projectRevision(withdrawn, draft, true), ...(current.aiAssisted?{aiAssisted:true as const}:{}), liveSnapshot: null };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  },

  async review(
    id: bigint,
    version: number,
    action: "submit" | "return" | "approve",
    session: SessionClaims,
    reason?: string,
    aiEvidenceReviewed?: boolean,
    schedule?: NewsReleaseSchedule,
  ): Promise<NewsModel> {
    return runNewsUtc(async (tx) => {
      const current = await lockWorkingStory(tx, id, version);
      // Hold the same epoch row that staff and grant changes update, then
      // read the current account and grants without the request auth cache.
      await tx.$queryRaw`SELECT epoch FROM public.authz_state WHERE id = 1 FOR SHARE`;
      const auth = await resolveAuthContextForUserId(session.userId, tx);
      const permission = action === "submit" ? "news.update" : "news.publish";
      if (!session.interactive || !auth?.staffEligible || auth.user.tokenVersion !== session.ver ||
          !["credentials", "google"].includes(auth.user.authProvider) ||
          !auth.permissions.includes(permission)) {
        throw new NewsServiceError(403, "An eligible human staff session is required");
      }

      const expected = action === "submit" ? "DRAFT" : "SUBMITTED";
      if (current.reviewState !== expected) {
        throw new NewsServiceError(409, "This revision is not in the required review state");
      }
      if (action !== "return" && current.materialCorrection && (!current.publishedAt || !current.correctionNote?.trim())) {
        throw new NewsServiceError(400, "A material correction requires a public correction note on a previously published story");
      }
      if (action !== "return" && (!current.thumbnailUrl?.startsWith("https://") ||
          !URL.canParse(current.thumbnailUrl) || !isMeaningfulCoverAltText(current.thumbnailAltText))) {
        throw new NewsServiceError(400, "Publication requires an HTTPS cover with meaningful alt text");
      }
      if (action === "approve") {
        if(current.aiAssisted && aiEvidenceReviewed!==true) throw new NewsServiceError(409,"Review the exact AI source evidence and explicitly confirm human verification before approval");
        await assertReviewCandidate(tx, current);
      }
      if (action !== "return") {
        await assertGalleryRevisionReady(tx,id,version,current.gallery);
        await assertVideoRevisionReady(tx,id,version,current.video,current.thumbnailUrl,current.thumbnailAltText);
      }
      const status = action === "submit" ? "SUBMITTED" : action === "return" ? "RETURNED" : "APPROVED";
      if (schedule && status !== "APPROVED") throw new NewsServiceError(400, "Only a human approval may schedule publication");
      if (status === "SUBMITTED") {
        await recordPublicationEvent(tx, id, version, "SUBMITTED", auth.user.id);
      } else {
        const at = await newsDatabaseNow(tx);
        const scheduledFor = schedule ? new Date(schedule.scheduledFor) : undefined;
        if (scheduledFor && (!Number.isFinite(scheduledFor.getTime()) || scheduledFor <= at)) {
          throw new NewsServiceError(400, "Scheduled release must be in the future");
        }
        const decision = await tx.newsReviewDecision.create({
          data: { newsId: id, version, outcome: status, actorId: auth.user.id, reason: reason ?? null,
            aiEvidenceReviewed: status === "APPROVED" && current.aiAssisted === true && aiEvidenceReviewed === true, decidedAt: at },
        });
        await tx.newsPublicationEvent.create({ data: {
          newsId: id, version, kind: status, actorKind: "HUMAN_REVIEWER",
          actorId: decision.actorId, occurredAt: decision.decidedAt, feedback: decision.reason,
        } });
        if (status === "APPROVED") {
          if (!schedule || !scheduledFor) {
            return releaseApprovedRevision(tx, current, version, decision.decidedAt, decision.actorId, "HUMAN_REVIEWER");
          }
          await tx.newsScheduledRelease.create({ data: {
            newsId: id, version, approvedActorId: decision.actorId, approvedAt: decision.decidedAt,
            approvedTokenVersion: auth.user.tokenVersion, scheduledFor, sourceTimeZone: schedule.sourceTimeZone,
          } });
        }
      }
      const revision = await tx.newsRevision.update({
        where: { newsId_version: { newsId: id, version } },
        data: { status, excerpt: deriveNewsExcerpt(current.metaDescription, current.content) },
        include: revisionInclude,
      });
      return { ...projectRevision(current, revision, true), liveSnapshot: current.liveSnapshot };
    });
  },

  async getSchedule(id: bigint): Promise<NewsScheduledRelease | null> {
    return readNewsUtc(async tx => {
      const job = await tx.newsScheduledRelease.findFirst({ where: { newsId: id, decision: { revision: { news: { deletedAt: null } } } }, orderBy: { version: "desc" } });
      if (!job) return null;
      const editor = await tx.user.findUnique({ where: { id: job.approvedActorId }, select: { name: true } });
      return scheduledDto(job, editor?.name ?? null);
    });
  },

  async cancelSchedule(id: bigint, version: number, scheduleId: string, session: SessionClaims): Promise<NewsScheduledRelease> {
    return runNewsUtc(async tx => {
      await lockWorkingStory(tx, id, version);
      await tx.$queryRaw`SELECT epoch FROM public.authz_state WHERE id=1 FOR SHARE`;
      const auth = await resolveAuthContextForUserId(session.userId, tx);
      if (!session.interactive || !auth?.staffEligible || auth.user.tokenVersion !== session.ver ||
          !["credentials","google"].includes(auth.user.authProvider) || !auth.permissions.includes("news.publish")) {
        throw new NewsServiceError(403, "An eligible human publishing editor is required");
      }
      const job = await lockSchedule(tx, scheduleId, id);
      if (!job || job.newsId !== id || job.version !== version || job.state !== "PENDING") {
        throw new NewsServiceError(409, "Schedule changed or is no longer pending");
      }
      const done = await tx.newsScheduledRelease.update({ where: { id: job.id }, data: {
        state: "CANCELLED", finishedAt: await newsDatabaseNow(tx), resultCode: "cancelled", cancelledBy: auth.user.id,
      } });
      const editor = await tx.user.findUnique({ where: { id: job.approvedActorId }, select: { name: true } });
      return scheduledDto(done, editor?.name ?? null);
    });
  },

  // Called only by the local operator worker; no HTTP or browser approval path.
  async runDueSchedule(jobId: string, newsId: bigint) {
    return runNewsUtc(async tx => {
      await tx.$queryRaw`SELECT id FROM public.news WHERE id=${newsId} FOR UPDATE`;
      await tx.$queryRaw`SELECT epoch FROM public.authz_state WHERE id=1 FOR SHARE`;
      const job = await lockSchedule(tx, jobId, newsId);
      const now = await newsDatabaseNow(tx);
      if (!job || job.newsId !== newsId || job.state !== "PENDING" || job.scheduledFor > now) return { outcome: "skipped" as const };
      const fail = async (code: string) => {
        await tx.newsScheduledRelease.update({ where: { id: job.id }, data: {
          state: "FAILED", attempts: { increment: 1 }, lastAttemptAt: now, finishedAt: now, resultCode: code,
        } });
        return { outcome: "failed" as const, code };
      };
      if (job.attempts >= 3) return { outcome: "skipped" as const };
      const story = await tx.news.findFirst({ where: { id: newsId, deletedAt: null }, include: staffDetailInclude });
      if (!story || story.revisions[0]?.version !== job.version || story.revisions[0]?.status !== "APPROVED" ||
          story.liveRevisionVersion === job.version) return fail("stale_revision");
      const decision = await tx.newsReviewDecision.findUnique({ where: { newsId_version: { newsId, version: job.version } } });
      if (!decision || decision.outcome !== "APPROVED" || decision.actorId !== job.approvedActorId ||
          decision.decidedAt.getTime() !== job.approvedAt.getTime()) return fail("missing_approval");
      const auth = await resolveAuthContextForUserId(decision.actorId, tx);
      if (!auth?.staffEligible || auth.user.tokenVersion !== job.approvedTokenVersion ||
          !["credentials","google"].includes(auth.user.authProvider) || !auth.permissions.includes("news.publish")) return fail("approval_revoked");
      const current = workingStory(story);
      if (current.aiAssisted && !decision.aiEvidenceReviewed) return fail("missing_ai_review");
      const previousRelease = await tx.newsPublicationEvent.findFirst({
        where: { newsId, version: job.version, kind: { in: ["RELEASED","REPUBLISHED"] } }, select: { id: true },
      });
      if (previousRelease) return fail("already_released");
      try {
        await assertReviewCandidate(tx, current);
        await assertGalleryRevisionReady(tx, newsId, job.version, current.gallery);
        await assertVideoRevisionReady(tx,newsId,job.version,current.video,current.thumbnailUrl,current.thumbnailAltText);
        if (current.materialCorrection && (!current.publishedAt || !current.correctionNote?.trim())) return fail("invalid_correction");
      } catch (error) {
        if (error instanceof NewsServiceError || error instanceof MediaRegistryError) return fail("ineligible_revision");
        throw error;
      }
      const releasedAt = await newsDatabaseNow(tx);
      await releaseApprovedRevision(tx, current, job.version, releasedAt, null, "SCHEDULER");
      await tx.newsScheduledRelease.update({ where: { id: job.id }, data: {
        state: "COMPLETED", attempts: { increment: 1 }, lastAttemptAt: now, finishedAt: releasedAt, resultCode: "released",
      } });
      return { outcome: "released" as const, lateMs: releasedAt.getTime() - job.scheduledFor.getTime() };
    });
  },

  // If the release transaction rolled back or the connection failed, record a
  // bounded retry only after rechecking the job under the same locks.
  async recordScheduleFailure(jobId: string, newsId: bigint) {
    return runNewsUtc(async tx => {
      await tx.$queryRaw`SELECT id FROM public.news WHERE id=${newsId} FOR UPDATE`;
      const job = await lockSchedule(tx, jobId, newsId);
      const now = await newsDatabaseNow(tx);
      if (!job || job.newsId !== newsId || job.state !== "PENDING" || job.scheduledFor > now) return;
      const attempts = Math.min(3, job.attempts + 1);
      await tx.newsScheduledRelease.update({ where: { id: job.id }, data: {
        attempts, lastAttemptAt: now, resultCode: "worker_error",
        ...(attempts === 3 ? { state: "FAILED", finishedAt: now } : {}),
      } });
    });
  },

  async softDelete(news: NewsModel, canPublish = false, expectedVersion?: number, actorId?: string): Promise<NewsModel> {
    if (news.publicationStatus === "PUBLISHED" && !canPublish) {
      throw new NewsServiceError(403, "Publication permission required");
    }
    return runNewsUtc(async (tx) => {
      const current = await lockWorkingStory(tx, news.id, expectedVersion);
      await cancelPendingSchedules(tx, news.id, "deleted", actorId);
      if (current.publicationStatus !== news.publicationStatus) {
        throw new NewsServiceError(409, "Publication changed; reload and retry");
      }
      if (current.publicationStatus === "PUBLISHED" && current.liveRevisionVersion !== null) {
        await recordPublicationEvent(tx, news.id, current.liveRevisionVersion, "WITHDRAWN", actorId);
        await tx.homepageLead.deleteMany({ where: { newsId: news.id } });
      }
      await clearBreakingPlacementForNews(tx, news.id);
      const story = await tx.news.update({
        where: { id: news.id },
        data: { deletedAt: new Date(), liveRevisionVersion: null },
        include: staffInclude,
      });
      return workingStory(story);
    });
  },
};

/** The approved live snapshot and public notices are read at one database
 * snapshot. Only material revisions with a real release event are eligible:
 * a newer submitted/returned draft or future merely approved revision never
 * leaks, and later nonmaterial edits do not erase earlier published corrections.
 * The output deliberately selects no private feedback or actor identifiers. */
async function findPublicDetail(identity: Pick<Prisma.NewsWhereInput, "id" | "slug">): Promise<NewsModel | null> {
  return readNewsUtc(async tx => {
    const story = await tx.news.findFirst({
      where: { ...publicNewsWhere(DEFAULT_NEWS_LIST_QUERY), ...identity },
      include: publicInclude,
    });
    if (!story || story.liveRevisionVersion === null) return null;
    const live = publicStory(story);
    if (!live) return null;
    const notices = await tx.newsPublicationEvent.findMany({
      where: {
        newsId: story.id, version: { lte: story.liveRevisionVersion },
        kind: { in: ["RELEASED", "REPUBLISHED"] },
        revision: { materialCorrection: true, correctionNote: { not: null }, status: "APPROVED" },
      },
      select: { version: true, occurredAt: true, revision: { select: { correctionNote: true } } },
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    });
    const seen = new Set<number>();
    live.publishedCorrections = notices.flatMap(event => {
      if (!event.revision.correctionNote || seen.has(event.version)) return [];
      seen.add(event.version);
      return [{ note: event.revision.correctionNote, publishedAt: event.occurredAt.toISOString() }];
    });
    return live;
  }, { isolationLevel: "RepeatableRead" });
}

async function recordPublicationEvent(
  tx: Prisma.TransactionClient, newsId: bigint, version: number,
  kind: "SUBMITTED" | "CORRECTION" | "WITHDRAWN", actorId?: string,
) {
  const at = await newsDatabaseNow(tx);
  await tx.newsPublicationEvent.create({ data: {
    newsId, version, kind, occurredAt: at, actorId: actorId ?? null,
    actorKind: actorId ? "STAFF_ACCOUNT" : "UNKNOWN",
  } });
}

async function assertReviewCandidate(tx: Prisma.TransactionClient, candidate: NewsModel) {
  if (!candidate.title.trim() || !candidate.author?.trim() ||
      !isMeaningfulCoverAltText(candidate.thumbnailAltText) || !candidate.thumbnailUrl?.startsWith("https://") ||
      !URL.canParse(candidate.thumbnailUrl) || !candidate.categoryId) {
    throw new NewsServiceError(400, "Publication requires a title, byline, active category and HTTPS cover with alt text");
  }
  await assertCategoryAssignable(tx, String(candidate.categoryId));
  try { await resolveTopicAssignments(tx,candidate.topics?.map(topic=>topic.topicId)??[]); }
  catch(error){ if(error instanceof NewsTopicError)throw new NewsServiceError(error.status,error.message); throw error; }
  const sanitized = sanitizeStoredRichText(candidate.content);
  if (sanitized !== candidate.content) {
    throw new NewsServiceError(400, "Save and resubmit sanitized content before publication");
  }
  const body = htmlToPlainText(sanitized ? decodeStoredRichText(sanitized) : null)
    .replace(/&[a-z][a-z0-9]*;/gi, "");
  const gallery = newsGallerySchema.safeParse(candidate.gallery);
  if (!gallery.success || (!/[\p{L}\p{N}]/u.test(body) && gallery.data.length === 0)) {
    throw new NewsServiceError(400, "Publication requires meaningful text or a complete photo gallery");
  }
}

const MAX_SLUG_LENGTH = 180;

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");
}

/** A numeric slug must never occupy the legacy numeric ID namespace. */
export function newsSlugBase(value: string): string {
  const slug = slugify(value) || "article";
  return /^\d+$/.test(slug) ? `article-${slug.slice(0, MAX_SLUG_LENGTH - "article-".length)}` : slug;
}

/**
 * Readable, unique slug among live articles: `my-title`, then `my-title-2`, …
 * The partial unique index `uq_news_slug_live` is the real guarantee; a
 * concurrent insert of the same slug surfaces as P2002 -> 409.
 */
async function uniqueNewsSlug(
  tx: Prisma.TransactionClient,
  source: string,
): Promise<string> {
  const base = newsSlugBase(source);
  const taken = await tx.news.findMany({
    where: { deletedAt: null, slug: { startsWith: base.slice(0, MAX_SLUG_LENGTH - 20) } },
    select: { slug: true },
  });
  const used = new Set(taken.map((row) => row.slug));
  if (!used.has(base)) return base;
  for (let suffix = 2; ; suffix += 1) {
    const ending = `-${suffix}`;
    const candidate = `${base.slice(0, MAX_SLUG_LENGTH - ending.length).replace(/-+$/, "")}${ending}`;
    if (!used.has(candidate)) return candidate;
  }
}
