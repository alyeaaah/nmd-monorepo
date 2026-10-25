import type { ShareLinkDto } from "@repo/shared-schema";
import { dashboardSharePaths } from "@repo/shared-schema";
import { prisma } from "../../../config/prisma";

const DESCRIPTION_MAX = 300;

function plainText(value: string | null | undefined): string | null {
  if (!value) return null;
  let text = value;
  try {
    // Rich text may be stored URL-encoded.
    if (/%[0-9a-f]{2}/i.test(text)) text = decodeURIComponent(text);
  } catch {
    /* keep raw */
  }
  text = text
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  return text.length > DESCRIPTION_MAX ? `${text.slice(0, DESCRIPTION_MAX - 1)}…` : text;
}

function httpsUrl(value: string | null | undefined): string | null {
  return value && /^https:\/\//i.test(value) ? value : null;
}

/** Resolves public share slugs. null -> 404 (missing, deleted, unpublished). */
export const shareLinksService = {
  async premiumContent(slug: string): Promise<ShareLinkDto | null> {
    const content = await prisma.premiumContent.findFirst({
      where: { slug, deletedAt: null, publicationStatus: "PUBLISHED" },
      select: { id: true, title: true, shortDescription: true, thumbnailUrl: true },
    });
    if (!content) return null;
    return {
      targetPath: dashboardSharePaths.premiumContent(content.id.toString()),
      preview: {
        title: content.title,
        description: plainText(content.shortDescription),
        imageUrl: httpsUrl(content.thumbnailUrl),
      },
    };
  },

  /**
   * Posts in an ACTIVE, OPEN space get a preview. Posts in request-to-join /
   * invitation-only spaces still resolve (members can open them) but without
   * a preview, so member-only titles never reach third-party chat caches.
   * Caption and attachments are never exposed; the image is the space cover.
   */
  async spacePost(spaceSlug: string, postId: string): Promise<ShareLinkDto | null> {
    const link = await prisma.spacePostSpace.findFirst({
      where: {
        postId,
        post: { deletedAt: null },
        space: { slug: spaceSlug, deletedAt: null },
      },
      select: {
        spaceId: true,
        post: { select: { title: true } },
        space: {
          select: { name: true, thumbnailUrl: true, status: true, accessType: true },
        },
      },
    });
    if (!link) return null;
    const describable = link.space.status === "ACTIVE" && link.space.accessType === "OPEN";
    return {
      targetPath: dashboardSharePaths.spacePost(link.spaceId, postId),
      preview: describable
        ? {
            title: link.post.title,
            description: `Discussion in ${link.space.name}`.slice(0, DESCRIPTION_MAX),
            imageUrl: httpsUrl(link.space.thumbnailUrl),
          }
        : null,
    };
  },
};
