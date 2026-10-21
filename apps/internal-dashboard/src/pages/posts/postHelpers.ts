import type { PostAttachmentInput } from "@repo/shared-schema";

export const POST_ACCEPT = "image/png,image/jpeg,application/pdf";
export const MAX_POST_ATTACHMENTS = 20;
export function validatePostFile(
  file: Pick<File, "type" | "size">,
): string | null {
  if (!["image/png", "image/jpeg", "application/pdf"].includes(file.type))
    return "Only PNG, JPEG, and PDF files are allowed.";
  if (file.size <= 0) return "Empty files cannot be attached.";
  if (file.size > 5 * 1024 * 1024)
    return "Each attachment must be 5 MB or smaller.";
  return null;
}
export function groupPostAttachments<
  T extends Pick<PostAttachmentInput, "type" | "sortOrder">,
>(attachments: readonly T[]) {
  return {
    images: attachments
      .filter((file) => file.type === "IMAGE")
      .sort((a, b) => a.sortOrder - b.sortOrder),
    pdfs: attachments
      .filter((file) => file.type === "PDF")
      .sort((a, b) => a.sortOrder - b.sortOrder),
  };
}
export function formatFileSize(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
