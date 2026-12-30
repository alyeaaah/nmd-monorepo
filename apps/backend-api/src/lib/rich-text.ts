import sanitizeHtml from "sanitize-html";
import {
  RICH_TEXT_ALLOWED_ATTRIBUTES,
  RICH_TEXT_ALLOWED_CLASSES,
  RICH_TEXT_ALLOWED_IMAGE_SCHEMES,
  RICH_TEXT_ALLOWED_SCHEMES,
  RICH_TEXT_ALLOWED_TAGS,
  decodeStoredRichText,
  isUrlEncodedRichText,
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

/** Sanitizes editor HTML against the shared rich-text allowlist. */
export function sanitizeRichText(html: string): string {
  return sanitizeHtml(html, options);
}

/**
 * Sanitizes a stored rich-text value while preserving its storage format:
 * URL-encoded input (what the dashboard sends) comes back URL-encoded.
 */
export function sanitizeStoredRichText(value: string): string;
export function sanitizeStoredRichText(value: null): null;
export function sanitizeStoredRichText(value: undefined): undefined;
export function sanitizeStoredRichText(
  value: string | null | undefined,
): string | null | undefined;
export function sanitizeStoredRichText(value: string | null | undefined) {
  if (value == null) return value;
  const clean = sanitizeRichText(decodeStoredRichText(value));
  return isUrlEncodedRichText(value) ? encodeURIComponent(clean) : clean;
}

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  "#39": "'",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
};

/** Rich-text HTML -> single-line plain text (tags stripped, entities decoded). */
export function htmlToPlainText(html: string | null | undefined): string {
  return (html ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (match, entity: string) => {
      const lower = entity.toLowerCase();
      if (lower.startsWith("#")) {
        const codePoint = lower.startsWith("#x")
          ? parseInt(lower.slice(2), 16)
          : Number(lower.slice(1));
        return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : " ";
      }
      return NAMED_ENTITIES[lower] ?? match;
    })
    .replace(/\s+/g, " ")
    .trim();
}
