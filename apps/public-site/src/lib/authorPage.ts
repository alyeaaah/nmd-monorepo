import { newsAuthorSlugSchema } from "@repo/shared-schema/v1";

export const AUTHOR_PAGE_SIZE = 12;
export const MAX_AUTHOR_PAGE = 1000;
export function normalizeAuthorPage(value: string | string[] | undefined): number {
  if (typeof value!=="string" || !/^\d+$/.test(value)) return 1;
  const page=Number(value);
  return Number.isSafeInteger(page)&&page>=1&&page<=MAX_AUTHOR_PAGE?page:1;
}
export function authorPageHref(slug:string,page=1) {
  const parsed=newsAuthorSlugSchema.safeParse(slug);
  if(!parsed.success) throw new Error("Invalid public author slug");
  const path="/authors/"+encodeURIComponent(parsed.data);
  return page>1?`${path}?page=${page}`:path;
}
