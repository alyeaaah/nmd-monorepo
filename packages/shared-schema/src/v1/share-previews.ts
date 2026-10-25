import { z } from "zod";
import { dataResponseSchema } from "../common";

/*
 * Public share links for HCP content. Links always carry a slug, never a bare
 * database id:
 *
 *   premium content  /share/premium-contents/<title-slug>-<unix-seconds>
 *   space post       /share/space-posts/<space-slug>-_-<post-uuid>
 *
 * The public site's /share/* pages resolve the slug, emit Open Graph tags for
 * chat-app previews, then forward the visitor to the dashboard.
 */

const kebabSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Separator between the space slug and the post id. Cannot occur in a kebab slug. */
export const SPACE_POST_SHARE_SEPARATOR = "-_-";

export function isPremiumContentShareSlug(value: string): boolean {
  return value.length <= 255 && kebabSlug.test(value);
}

export function spacePostShareSlug(spaceSlug: string, postId: string): string {
  return `${spaceSlug}${SPACE_POST_SHARE_SEPARATOR}${postId}`;
}

export function parseSpacePostShareSlug(
  value: string,
): { spaceSlug: string; postId: string } | null {
  const at = value.lastIndexOf(SPACE_POST_SHARE_SEPARATOR);
  if (at <= 0 || value.length > 230) return null;
  const spaceSlug = value.slice(0, at);
  const postId = value.slice(at + SPACE_POST_SHARE_SEPARATOR.length);
  return kebabSlug.test(spaceSlug) && uuid.test(postId)
    ? { spaceSlug, postId: postId.toLowerCase() }
    : null;
}

/**
 * Preview metadata. PUBLIC and unauthenticated: never add body, caption,
 * attachments, author or anything else from the content itself.
 */
export const sharePreviewDtoSchema = z.object({
  title: z.string().max(255),
  description: z.string().max(300).nullable(),
  imageUrl: z.string().url().nullable(),
});
export type SharePreviewDto = z.infer<typeof sharePreviewDtoSchema>;

/**
 * A resolved share link: where to send the visitor in the dashboard, plus the
 * preview when the content may be described publicly (null otherwise, e.g. a
 * post in a members-only space).
 */
export const shareLinkDtoSchema = z.object({
  targetPath: z.string().regex(/^\/dashboard\/hcp\/[^\s]*$/),
  preview: sharePreviewDtoSchema.nullable(),
});
export type ShareLinkDto = z.infer<typeof shareLinkDtoSchema>;
export const shareLinkResponseSchema = dataResponseSchema(shareLinkDtoSchema);

/** Backend endpoints (public). */
export const shareLinkApiPaths = {
  premiumContent: (slug: string) =>
    `/api/v1/public/share-links/premium-contents/${encodeURIComponent(slug)}`,
  spacePost: (shareSlug: string) =>
    `/api/v1/public/share-links/space-posts/${encodeURIComponent(shareSlug)}`,
} as const;

/** Public-site share pages (relative to PUBLIC_URL). */
export const publicSharePaths = {
  premiumContent: (slug: string) => `/share/premium-contents/${encodeURIComponent(slug)}`,
  spacePost: (spaceSlug: string, postId: string) =>
    `/share/space-posts/${encodeURIComponent(spacePostShareSlug(spaceSlug, postId))}`,
} as const;

/** Dashboard destinations (relative to the dashboard origin, incl. the /dashboard base). */
export const dashboardSharePaths = {
  premiumContent: (id: string) => `/dashboard/hcp/premium-content/${encodeURIComponent(id)}`,
  premiumContentList: () => "/dashboard/hcp/premium-content",
  spacePost: (spaceId: string, postId: string) =>
    `/dashboard/hcp/spaces/${encodeURIComponent(spaceId)}?postId=${encodeURIComponent(postId)}`,
  spaceList: () => "/dashboard/hcp/spaces",
} as const;
