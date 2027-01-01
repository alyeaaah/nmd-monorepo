import { imageResizerDimension } from "@repo/ui/utils/image";
import { clientEnv } from "@/config/env";

export const SITE_NAME = "NMDC Feed";
export const SITE_URL = new URL(clientEnv.PUBLIC_URL);

// No region or article language has been approved for launch yet. The
// inherited Nigeria setting must not describe NMDC Feed. Operators can set
// this optional server-side Open Graph locale after editorial confirmation.
export const PUBLICATION_LOCALE = process.env.NMDC_PUBLICATION_LOCALE?.trim() || undefined;
if (PUBLICATION_LOCALE && !/^[a-z]{2,3}_[A-Z]{2}$/.test(PUBLICATION_LOCALE)) {
  throw new Error("NMDC_PUBLICATION_LOCALE must use language_TERRITORY format");
}

export function absoluteUrl(path: string) {
  return new URL(path, SITE_URL).toString();
}

/** Only valid HTTP(S) asset references or site-root relative paths are valid
 * for public previews; no data/javascript schemes, protocol-relative URLs,
 * embedded credentials or malformed values. */
export function publicImageUrl(value: string | null | undefined) {
  if (!value?.trim()) return undefined;
  const candidate = value.trim();
  if (candidate.includes("\\") || /[\x00-\x1f\x7f]/.test(candidate)) return undefined;
  try {
    const url = candidate.startsWith("/") && !candidate.startsWith("//")
      ? new URL(candidate, SITE_URL)
      : new URL(candidate);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return undefined;
    url.hash = "";
    return url.href;
  } catch {
    return undefined;
  }
}

/** Wide transformed preview for storage URLs that support it. */
export function socialImageUrl(url: string | null | undefined) {
  const safeUrl = publicImageUrl(url);
  return safeUrl ? imageResizerDimension(safeUrl, 1200, "w") : undefined;
}

/** JSON-LD for a <script type="application/ld+json">; "<" is escaped so content can't close the tag. */
export function jsonLd(data: Record<string, unknown>) {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}
