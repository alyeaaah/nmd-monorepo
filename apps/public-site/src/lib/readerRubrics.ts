import { cache } from "react";
import { getPublicNewsCategories, getPublicNewsPage } from "./publicApi";
import { resolveHomepageStories } from "./homepage";
export type ReaderRubric = { id: string; slug: string; name: string };
export const RUBRIC_HOME_LIMIT = 9;
export const RUBRIC_PAGE_SIZE = 2;
export const getReaderRubrics = cache(
  async (): Promise<ReaderRubric[] | null> => {
    try {
      const response = await getPublicNewsCategories();
      const seen = new Set<string>();
      return response.data
        .filter(
          (category) =>
            category.status &&
            category.deletedAt === null &&
            !seen.has(category.slug) &&
            seen.add(category.slug),
        )
        .map(({ id, slug, name }) => ({ id, slug, name }));
    } catch {
      return null;
    }
  },
);
/** At most nine category requests in batches of three, each two public articles. */
export async function loadRubricHighlights(rubrics: ReaderRubric[]) {
  const result = [];
  for (let i = 0; i < Math.min(rubrics.length, RUBRIC_HOME_LIMIT); i += 3) {
    result.push(
      ...(await Promise.all(
        rubrics
          .slice(i, Math.min(i + 3, RUBRIC_HOME_LIMIT))
          .map(async (rubric) => {
            try {
              const data = await getPublicNewsPage({
                page: 1,
                pageSize: RUBRIC_PAGE_SIZE,
                categoryId: rubric.id,
                sortBy: "publishedAt",
              });
              const { lead, latest } = resolveHomepageStories(null, data.data);
              return {
                rubric,
                lead,
                latest,
                state: lead ? ("ready" as const) : ("empty" as const),
              };
            } catch {
              return {
                rubric,
                lead: null,
                latest: [],
                state: "error" as const,
              };
            }
          }),
      )),
    );
  }
  return result;
}
export async function loadVisualStories() {
  try {
    const response = await getPublicNewsPage({
      page: 1,
      pageSize: 3,
      sortBy: "publishedAt",
      mediaFormat: "gallery",
    });
    const { lead, latest } = resolveHomepageStories(
      null,
      response.data.filter((item) => item.hasGallery === true),
    );
    return {
      stories: lead ? [lead, ...latest] : [],
      state: lead ? ("ready" as const) : ("empty" as const),
    };
  } catch {
    return { stories: [], state: "error" as const };
  }
}
