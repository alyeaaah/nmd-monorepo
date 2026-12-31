import { RICH_TEXT_ALLOWED_TAGS, RICH_TEXT_ALLOWED_ATTRIBUTES } from "@repo/shared-schema";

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


/** Preview media use HTTPS only and no referrer. No article/navigation URL. */
export function safePreviewImageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

/** The staff preview API returns already-decoded, server-sanitized markup.
 * Apply a second allowlist in an inert template before inserting it. Do not
 * turn article links into navigable public requests in a private preview. */
export function sanitizedPrivatePreviewContent(value: string) {
  const template = document.createElement("template");
  template.innerHTML = value;
  const allowed = new Set<string>(RICH_TEXT_ALLOWED_TAGS.map(tag => tag.toUpperCase()));
  for (const element of Array.from(template.content.querySelectorAll("*"))) {
    if (!allowed.has(element.tagName)) { element.remove(); continue; }
    const tag = element.tagName.toLowerCase();
    for (const attribute of Array.from(element.attributes)) {
      if (!(RICH_TEXT_ALLOWED_ATTRIBUTES[tag] ?? []).includes(attribute.name)) element.removeAttribute(attribute.name);
    }
    if (tag === "a") {
      // Link text is preserved, but preview navigation and tracking are disabled.
      element.removeAttribute("href");
      element.removeAttribute("target");
      element.removeAttribute("rel");
    } else if (tag === "img") {
      const src = safePreviewImageUrl(element.getAttribute("src"));
      if (!src) { element.replaceWith(document.createTextNode(element.getAttribute("alt") ?? "Image unavailable")); continue; }
      element.setAttribute("src", src);
      element.setAttribute("referrerpolicy", "no-referrer");
      element.setAttribute("loading", "lazy");
      element.setAttribute("alt", element.getAttribute("alt") ?? "");
    }
    if (/^h[1-6]$/.test(tag)) {
      const heading = document.createElement(`h${Math.min(Number(tag[1]) + 1, 6)}`);
      heading.append(...element.childNodes);
      element.replaceWith(heading);
    } else if (tag === "table") {
      const wrapper = document.createElement("div");
      wrapper.className = "max-w-full overflow-x-auto";
      wrapper.setAttribute("role", "region");
      wrapper.setAttribute("aria-label", "Article table");
      wrapper.setAttribute("tabindex", "0");
      element.replaceWith(wrapper);
      wrapper.append(element);
    }
  }
  return template.innerHTML;
}
