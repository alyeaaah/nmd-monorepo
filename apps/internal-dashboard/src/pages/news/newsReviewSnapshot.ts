import { decodeStoredRichText, type NewsDto, type NewsReviewSnapshot } from "@repo/shared-schema";

export const newsReviewLabel = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted for review",
  RETURNED: "Returned for changes",
  APPROVED: "Approved",
} as const;

export function snapshotFromNews(news: NewsDto): NewsReviewSnapshot | null {
  if (news.revisionVersion === undefined) return null;
  return {
    version: news.revisionVersion,
    title: news.title,
    author: news.author,
    ...(news.authorProfile !== undefined ? {authorProfile:news.authorProfile} : {}),
    ...(news.topics !== undefined ? {topics:news.topics,topicIds:news.topicIds} : {}),
    category: news.category ? { id: news.category.id, name: news.category.name } : null,
    thumbnailUrl: news.thumbnailUrl,
    thumbnailAltText: news.thumbnailAltText ?? null,
    thumbnailCredit: news.thumbnailCredit ?? null,
    content: news.content,
    metaDescription: news.metaDescription,
    materialCorrection: news.materialCorrection ?? false,
    correctionNote: news.correctionNote ?? null,
    gallery: news.gallery ?? [],
    video: news.video ?? null,
  };
}

const storedContent = (value: string | null) => value === null ? null : decodeStoredRichText(value);
const fields = [
  { key: "title", label: "Title", get: (s: NewsReviewSnapshot) => s.title },
  { key: "author", label: "Byline", get: (s: NewsReviewSnapshot) => s.author },
  { key: "topics", label: "Story topics", get: (s: NewsReviewSnapshot) => (s.topics??[]).map(topic=>topic.name).join(", ")||null },
  { key: "authorProfile", label: "Author identity", get: (s: NewsReviewSnapshot) => s.authorProfile ? `/${s.authorProfile.slug}` : null },
  { key: "category", label: "Category", get: (s: NewsReviewSnapshot) => s.category ? `${s.category.name} (#${s.category.id})` : null },
  { key: "thumbnailUrl", label: "Cover image URL", get: (s: NewsReviewSnapshot) => s.thumbnailUrl },
  { key: "thumbnailAltText", label: "Cover alt text", get: (s: NewsReviewSnapshot) => s.thumbnailAltText },
  { key: "thumbnailCredit", label: "Cover image credit", get: (s: NewsReviewSnapshot) => s.thumbnailCredit ?? null },
  { key: "metaDescription", label: "Meta description", get: (s: NewsReviewSnapshot) => s.metaDescription },
  { key: "materialCorrection", label: "Material correction", get: (s: NewsReviewSnapshot) => s.materialCorrection ? "Yes" : "No" },
  { key: "correctionNote", label: "Public correction note", get: (s: NewsReviewSnapshot) => s.correctionNote ?? null },
  { key: "content", label: "Article content (saved markup)", get: (s: NewsReviewSnapshot) => storedContent(s.content) },
  { key: "video", label: "Video metadata, captions and transcript", get: (s: NewsReviewSnapshot) => s.video ? JSON.stringify(s.video, null, 2) : null },
  { key: "gallery", label: "Photo gallery", get: (s: NewsReviewSnapshot) => s.gallery.length ? JSON.stringify(s.gallery, null, 2) : null },
] as const;

export function reviewSnapshotFields(snapshot: NewsReviewSnapshot) {
  return fields.map(field => ({ key: field.key, label: field.label, value: field.get(snapshot) }));
}

/** Compare only fields persisted in the two exact revisions; no inferred AI/source claims. */
export function compareReviewSnapshots(live: NewsReviewSnapshot, submitted: NewsReviewSnapshot) {
  return fields.map(field => ({
    key: field.key, label: field.label, before: field.get(live), after: field.get(submitted),
  })).filter(field => field.before !== field.after);
}
