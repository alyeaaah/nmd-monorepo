export const SECTION_PAGE_SIZE = 9;
// Keep the offset within PostgreSQL/Prisma's signed integer range.
const MAX_PAGE = Math.floor(2_147_483_647 / SECTION_PAGE_SIZE) + 1;

export function normalizeSectionPage(value: string | string[] | undefined): number {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return 1;
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 && page <= MAX_PAGE ? page : 1;
}

export function sectionPageHref(slug: string, page = 1): string {
  const path = `/section/${encodeURIComponent(slug)}`;
  return page > 1 ? `${path}?page=${page}` : path;
}
