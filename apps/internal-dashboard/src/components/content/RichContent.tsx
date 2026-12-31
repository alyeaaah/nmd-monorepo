import { useMemo } from "react";

import { sanitizedContent, sanitizedPrivatePreviewContent } from "./richContentHtml";

export function RichContent({
  value,
  tone = "body",
  privatePreview = false,
}: {
  value: string;
  tone?: "body" | "navy";
  privatePreview?: boolean;
}) {
  const html = useMemo(() => privatePreview ? sanitizedPrivatePreviewContent(value) : sanitizedContent(value), [value, privatePreview]);
  return (
    <div
      className={`${tone === "navy" ? "text-navy-500" : "text-gray-secondaryText"} w-full min-w-0 max-w-full whitespace-normal break-words ${privatePreview ? "text-base leading-relaxed" : "text-body-sm"} [&_img]:h-auto [&_img]:max-w-full [&_pre]:whitespace-pre-wrap [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_a]:text-navy-500 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-navy-200 [&_blockquote]:pl-4 [&_h1]:text-heading-5 [&_h2]:text-heading-6 [&_h3]:text-body-lg [&_h4]:text-body-md [&_h5]:text-body-sm [&_h6]:text-body-xs [&_h1]:font-display [&_h2]:font-display [&_h3]:font-display [&_h4]:font-semibold [&_h5]:font-semibold [&_h6]:font-semibold [&_li]:mb-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-4 [&_ul]:list-disc [&_ul]:pl-5`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
