import { publicSharePaths } from "@repo/shared-schema";
import { env } from "../config/env";

/**
 * HCP share links point at the PUBLIC site: its server-rendered /share/* pages
 * carry the Open Graph tags chat apps need for a preview, then forward to the
 * dashboard (via login when signed out). The dashboard SPA itself cannot be
 * unfurled.
 */
export const hcpShareUrls = {
  /** `slug` is the premium content's immutable share slug (never its id). */
  premiumContent: (slug: string) =>
    new URL(publicSharePaths.premiumContent(slug), env.PUBLIC_URL).toString(),
  /** `<space-slug>-_-<post-uuid>` */
  spacePost: (spaceSlug: string, postId: string) =>
    new URL(publicSharePaths.spacePost(spaceSlug, postId), env.PUBLIC_URL).toString(),
};
