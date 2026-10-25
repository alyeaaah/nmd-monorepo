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
    .replace(/\s+/g, " ")
    .trim();
}
