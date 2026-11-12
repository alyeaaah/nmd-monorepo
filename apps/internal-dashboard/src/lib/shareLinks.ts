import { publicSharePaths } from "@repo/shared-schema";
import { env } from "../config/env";

/**
 * HCP share links point at the PUBLIC site: its server-rendered /share/* pages
 * carry the Open Graph tags chat apps need for a preview, then forward to the
 * dashboard (via login when signed out). The dashboard SPA itself cannot be
 * unfurled.
 */
export const hcpShareUrls = {
  /** `<space-slug>-_-<post-uuid>` */
  spacePost: (spaceSlug: string, postId: string) =>
    new URL(publicSharePaths.spacePost(spaceSlug, postId), env.PUBLIC_URL).toString(),
};
