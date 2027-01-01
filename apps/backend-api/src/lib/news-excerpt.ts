import { boundNewsExcerpt, decodeStoredRichText } from "@repo/shared-schema";
import { htmlToPlainText, sanitizeRichText } from "./rich-text";

function descriptionText(value: string | null | undefined) {
  return value ? boundNewsExcerpt(htmlToPlainText(sanitizeRichText(decodeStoredRichText(value)))) : "";
}

/** Same deterministic derivation for writes and offline legacy backfill.
 * Description wins only when it has visible text. No markup or attributes
 * are emitted, and the result is always rendered as text, not HTML.
 */
export function deriveNewsExcerpt(
  description: string | null | undefined,
  body: string | null | undefined,
): string {
  return descriptionText(description) || descriptionText(body);
}
