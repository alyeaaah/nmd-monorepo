export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg"] as const;

export type UploadImageError = {
  kind: "invalid-type" | "too-large" | "upload-failed";
  message: string;
};

/**
 * Validate a file before it is transferred. Returns a concrete error when the
 * file is not a PNG/JPEG or exceeds the size cap, so callers can reject it
 * without starting a network request.
 */
export function validateImageFile(file: File): UploadImageError | null {
  if (
    !ACCEPTED_IMAGE_TYPES.includes(
      file.type as (typeof ACCEPTED_IMAGE_TYPES)[number],
    )
  ) {
    return {
      kind: "invalid-type",
      message: "Only PNG and JPEG images are allowed.",
    };
  }

  if (file.size > MAX_IMAGE_BYTES) {
    return { kind: "too-large", message: "File exceeds 5MB limit." };
  }

  return null;
}
