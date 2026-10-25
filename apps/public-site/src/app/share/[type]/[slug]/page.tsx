import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  dashboardSharePaths,
  isPremiumContentShareSlug,
  parseSpacePostShareSlug,
  type ShareLinkDto,
} from "@repo/shared-schema";
import { clientEnv } from "@/config/env";
import { dashboardUrlForReturnPath } from "@/app/auth/login/returnPath";
import { getPremiumContentShareLink, getSpacePostShareLink } from "@/lib/publicApi";
import { ShareRedirect } from "../../ShareRedirect";

/*
 * Public share links: /share/:type/:slug
 *
 *   /share/premium-contents/<title-slug>-<unix-seconds>
 *   /share/space-posts/<space-slug>-_-<post-uuid>
 *
 * Renders Open Graph tags for chat-app previews, then forwards the visitor to
 * the dashboard (which sends signed-out visitors through login).
 */

type Props = { params: { type: string; slug: string } };

// Rendered on first hit, then cached until the backend revalidates the type's
// tag (admin edits) or the fallback TTL passes.
export const revalidate = 3600;

const SITE_NAME = "Dexa Medica";
const FALLBACK_TITLE = "Shared with you on Dexa Medica HCP";
const FALLBACK_DESCRIPTION = "Sign in to the HCP portal to view this content.";

type ShareType = {
  isValidSlug: (slug: string) => boolean;
  resolve: (slug: string) => Promise<ShareLinkDto | null>;
  /** Where to send the visitor when the slug no longer resolves. */
  fallbackPath: string;
};

const SHARE_TYPES: Record<string, ShareType> = {
  "premium-contents": {
    isValidSlug: isPremiumContentShareSlug,
    resolve: getPremiumContentShareLink,
    fallbackPath: dashboardSharePaths.premiumContentList(),
  },
  "space-posts": {
    isValidSlug: (slug) => parseSpacePostShareSlug(slug) !== null,
    resolve: getSpacePostShareLink,
    fallbackPath: dashboardSharePaths.spaceList(),
  },
};

function shareTypeFor({ type, slug }: Props["params"]): ShareType | null {
  const shareType = Object.prototype.hasOwnProperty.call(SHARE_TYPES, type) ? SHARE_TYPES[type] : undefined;
  return shareType?.isValidSlug(slug) ? shareType : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const shareType = shareTypeFor(params);
  if (!shareType) return {};

  const preview = (await shareType.resolve(params.slug))?.preview;
  const title = preview?.title ?? FALLBACK_TITLE;
  const description = preview?.description ?? FALLBACK_DESCRIPTION;
  const images = preview?.imageUrl ? [{ url: preview.imageUrl, alt: title }] : undefined;
  const url = new URL(`/share/${params.type}/${params.slug}`, clientEnv.PUBLIC_URL).toString();

  return {
    title: { absolute: preview ? `${title} | ${SITE_NAME}` : FALLBACK_TITLE },
    description,
    // Share pages only exist to be unfurled by chat apps: never index them.
    robots: { index: false, follow: false },
    alternates: { canonical: url },
    openGraph: { type: "article", siteName: SITE_NAME, url, title, description, images },
    twitter: {
      card: images ? "summary_large_image" : "summary",
      title,
      description,
      images: images?.map((image) => image.url),
    },
  };
}

export default async function SharePage({ params }: Props) {
  const shareType = shareTypeFor(params);
  if (!shareType) notFound();

  const link = await shareType.resolve(params.slug);
  return (
    <ShareRedirect
      href={dashboardUrlForReturnPath(
        link?.targetPath ?? shareType.fallbackPath,
        clientEnv.DASHBOARD_URL,
      )}
      title={link?.preview?.title ?? null}
    />
  );
}
