/**
 * Single allowlist for editor-authored rich text (e.g. news content).
 *
 * The backend enforces it on write and the public site re-applies it on
 * render, so both must import it from here rather than keeping their own copy.
 * Plain data only: this package must not depend on an HTML sanitizer.
 */
export const RICH_TEXT_ALLOWED_TAGS = [
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "blockquote",
  "a",
  "span",
  "div",
  "img",
  "table",
  "caption",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
] as const;

export const RICH_TEXT_ALLOWED_ATTRIBUTES: Record<string, string[]> = {
  a: ["href", "target", "rel"],
  img: ["src", "alt", "width", "height"],
  th: ["scope", "colspan", "rowspan"],
  td: ["colspan", "rowspan"],
};

/** Quill formatting classes plus the editor's heading tokens. */
export const RICH_TEXT_ALLOWED_CLASSES: Record<string, string[]> = {
  "*": ["ql-*", "text-heading-*"],
};

export const RICH_TEXT_ALLOWED_SCHEMES = ["http", "https", "mailto"] as const;
export const RICH_TEXT_ALLOWED_IMAGE_SCHEMES = ["https"] as const;

/**
 * Stored rich text is URL-encoded by the dashboard. Returns the decoded HTML
 * when `value` is an encoded payload, otherwise `value` unchanged. Never throws
 * (a literal "%" in unencoded HTML used to crash `decodeURIComponent`).
 */
export function decodeStoredRichText(value: string): string {
  return isUrlEncodedRichText(value) ? decodeURIComponent(value) : value;
}

export function isUrlEncodedRichText(value: string): boolean {
  try {
    return encodeURIComponent(decodeURIComponent(value)) === value;
  } catch {
    return false;
  }
}
