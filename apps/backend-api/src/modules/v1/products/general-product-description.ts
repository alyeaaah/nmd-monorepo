import sanitizeHtml from "sanitize-html";
import { decodeStoredRichText, isUrlEncodedRichText } from "@repo/shared-schema";
import { htmlToPlainText } from "../../../lib/rich-text";

/** General product description supports formatting and safe links; inline
 * images are excluded so all product imagery follows the finalized upload
 * path. The output is sanitized again at the public projection boundary. */
export function sanitizeGeneralDescription(value: string | null | undefined): string | null {
  if (value == null) return null;
  const clean = sanitizeHtml(decodeStoredRichText(value), {
    allowedTags: ["p","br","strong","b","em","i","u","ul","ol","li","blockquote","a"],
    allowedAttributes: {a:["href","target","rel"]},
    allowedSchemes:["https","http","mailto"],
    allowProtocolRelative:false,
    transformTags: {a:sanitizeHtml.simpleTransform("a",{target:"_blank",rel:"noopener noreferrer"})},
  }).trim();
  return clean ? (isUrlEncodedRichText(value) ? encodeURIComponent(clean) : clean) : null;
}

export function meaningfulGeneralDescription(value: string | null): boolean {
  return /[\p{L}\p{N}]/u.test(htmlToPlainText(decodeStoredRichText(value??"")));
}
