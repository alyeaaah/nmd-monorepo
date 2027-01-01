import { newsTopicSlugSchema } from "@repo/shared-schema/v1";

export const TOPIC_PAGE_SIZE = 12;
export const MAX_TOPIC_PAGE = 1000;
export function normalizeTopicPage(value: string | string[] | undefined): number {
  if (typeof value!=="string" || !/^\d+$/.test(value)) return 1;
  const page=Number(value);
  return Number.isSafeInteger(page)&&page>=1&&page<=MAX_TOPIC_PAGE?page:1;
}
export function topicPageHref(slug:string,page=1) {
  const parsed=newsTopicSlugSchema.safeParse(slug);
  if(!parsed.success) throw new Error("Invalid public topic slug");
  const path="/topics/"+encodeURIComponent(parsed.data);
  return page>1?`${path}?page=${page}`:path;
}
