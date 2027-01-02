import { parseDocument, DomUtils } from "htmlparser2";

/** Only accepts the existing server-sanitized, normalized article HTML.
 * Open/close tags and nested rich content remain whole; no regex/string split.
 * If the first useful block is not text or no following top-level heading
 * exists, omit the optional placement instead of guessing a boundary. */
export function splitSanitizedArticleForAd(
  html: string,
): { lede: string; remainder: string } | null {
  const nodes = parseDocument(html).children;
  const meaningful = nodes.filter(
    (node) =>
      node.type !== "comment" &&
      (node.type !== "text" || Boolean(node.data.trim())),
  );
  const first = meaningful[0];
  if (
    !first ||
    !DomUtils.isTag(first) ||
    first.name !== "p" ||
    !DomUtils.textContent(first).trim()
  )
    return null;
  const heading = meaningful
    .slice(1)
    .find(
      (node) =>
        DomUtils.isTag(node) &&
        ["h2", "h3", "h4", "h5", "h6"].includes(node.name),
    );
  if (!heading) return null;
  const index = nodes.indexOf(first);
  return {
    lede: DomUtils.getOuterHTML(nodes.slice(0, index + 1)),
    remainder: DomUtils.getOuterHTML(nodes.slice(index + 1)),
  };
}
