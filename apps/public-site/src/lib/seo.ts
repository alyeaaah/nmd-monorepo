import { imageResizerDimension } from "@repo/ui/utils/image";
import { clientEnv } from "@/config/env";

export const SITE_NAME = "Dexa Nigeria";
export const SITE_URL = new URL(clientEnv.PUBLIC_URL);

export function absoluteUrl(path: string) {
  return new URL(path, SITE_URL).toString();
}

/** 1200px wide: what Facebook, LinkedIn and WhatsApp expect for link previews. */
export function socialImageUrl(url: string | null | undefined) {
  return url ? imageResizerDimension(url, 1200, "w") : undefined;
}

/** JSON-LD for a <script type="application/ld+json">; "<" is escaped so content can't close the tag. */
export function jsonLd(data: Record<string, unknown>) {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}
