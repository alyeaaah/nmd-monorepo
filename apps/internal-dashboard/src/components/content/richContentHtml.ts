// Keep editor formatting while excluding executable HTML and arbitrary attributes.
export function sanitizedContent(value: string) {
  let html = value;
  if (/%3c/i.test(value) && !value.includes("<")) {
    try {
      html = decodeURIComponent(value);
    } catch {
      /* Preserve unencoded text. */
    }
  }
  const document = new DOMParser().parseFromString(html, "text/html");
  const allowed = new Set([
    "P",
    "BR",
    "STRONG",
    "B",
    "EM",
    "I",
    "U",
    "S",
    "H1",
    "H2",
    "H3",
    "H4",
    "H5",
    "H6",
    "UL",
    "OL",
    "LI",
    "BLOCKQUOTE",
    "A",
    "SPAN",
    "DIV",
  ]);
  for (const element of Array.from(document.body.querySelectorAll("*"))) {
    if (!allowed.has(element.tagName)) {
      element.remove();
      continue;
    }
    const href = element.tagName === "A" ? element.getAttribute("href") : null;
    for (const attribute of Array.from(element.attributes))
      element.removeAttribute(attribute.name);
    if (href && /^(https?:\/\/|mailto:)/i.test(href)) {
      element.setAttribute("href", href);
      element.setAttribute("target", "_blank");
      element.setAttribute("rel", "noopener noreferrer");
    }
  }
  // Pasted editor content often uses non-breaking spaces between every word.
  // Normalize text nodes only, preserving attributes and HTML structure.
  const textNodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = textNodes.nextNode())) {
    node.textContent = node.textContent?.replace(/[\u00a0\u202f]/g, " ") ?? "";
  }
  return document.body.innerHTML;
}
