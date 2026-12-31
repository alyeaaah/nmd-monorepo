import "server-only";
import sanitizeHtml from "sanitize-html";
import {
  RICH_TEXT_ALLOWED_ATTRIBUTES,
  RICH_TEXT_ALLOWED_CLASSES,
  RICH_TEXT_ALLOWED_IMAGE_SCHEMES,
  RICH_TEXT_ALLOWED_SCHEMES,
  RICH_TEXT_ALLOWED_TAGS,
  decodeStoredRichText,
} from "@repo/shared-schema";

const options: sanitizeHtml.IOptions = {
  allowedTags: [...RICH_TEXT_ALLOWED_TAGS],
  allowedAttributes: RICH_TEXT_ALLOWED_ATTRIBUTES,
  allowedClasses: RICH_TEXT_ALLOWED_CLASSES,
  allowedSchemes: [...RICH_TEXT_ALLOWED_SCHEMES],
  allowedSchemesByTag: { img: [...RICH_TEXT_ALLOWED_IMAGE_SCHEMES] },
  allowProtocolRelative: false,
  disallowedTagsMode: "discard",
  transformTags: {
    a: sanitizeHtml.simpleTransform("a", {
      target: "_blank",
      rel: "noopener noreferrer",
    }),
  },
};

/**
 * Decodes a stored rich-text value and sanitizes it for rendering.
 * Defense in depth: the API already sanitizes on write, but rows written
 * before that (or by any other path) must never reach dangerouslySetInnerHTML
 * unsanitized. Runs on the server only; sanitize-html never ships to clients.
 */
export function renderableRichText(stored: string | null | undefined): string {
  if (!stored) return "";
  return sanitizeHtml(decodeStoredRichText(stored), options);
}

export function plainTextFromRichText(stored: string | null | undefined): string {
  if (!stored) return "";
  return sanitizeHtml(decodeStoredRichText(stored), {
    allowedTags: [],
    allowedAttributes: {},
  })
    // sanitize-html returns escaped HTML even with no allowed tags. Decode
    // exactly that output once, for React text and metadata (never raw HTML).
    .replace(/&(amp|lt|gt);/g, (_, entity: "amp" | "lt" | "gt") => ({ amp: "&", lt: "<", gt: ">" }[entity]))
    .replace(/\s+/g, " ")
    .trim();
}


/** Normalize sanitized article markup beneath the page's sole h1. Each
 * table keeps its semantic elements and gets a keyboard-scrollable region.
 * Only fixed application code adds wrapper markup; editor attributes remain
 * subject to the sanitizer above. */
export function renderableArticleBody(stored: string | null | undefined): string {
  const html = renderableRichText(stored);
  if (!html.trim()) return "";
  if (!/<[a-z][^>]*>/i.test(html)) return `<p class="article-plain-text">${html}</p>`;
  const headings = html.replace(/<(\/?)(h[1-6])(\s[^>]*)?>/gi, (_match, close: string, tag: string, attrs = "") => {
    const level = Number(tag.slice(1));
    const mapped = `h${Math.min(level + 1, 6)}`;
    if (close) return `</${mapped}>`;
    // Preserve sanctioned editor alignment classes, not heading sizes that
    // could override the article's reading hierarchy.
    const clean = attrs.replace(/\bclass="([^"]*)"/gi, (_m: string, classes: string) => {
      const retained = classes.split(/\s+/).filter(c => c && !c.startsWith("text-heading-")).join(" ");
      return retained ? `class="${retained}"` : "";
    });
    return `<${mapped}${clean}>`;
  });
  return headings
    .replace(/<table(\s[^>]*)?>/gi, match => `<div class="news-table-scroll" tabindex="0" role="region" aria-label="Article table">${match}`)
    .replace(/<\/table>/gi, "</table></div>");
}
