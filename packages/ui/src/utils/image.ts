/**
 * Inserts a Cloudinary on-the-fly transformation that crops and resizes the
 * image to a fixed `size` on the given `dimension`.
 *
 * Example:
 *   imageResizerDimension("https://res.cloudinary.com/x/image/upload/v1/a.jpg", 300, "h")
 *   => ".../upload/c_fill,h_300/v1/a.jpg"
 */
export const imageResizerDimension = (
  url: string,
  size = 300,
  dimension: "w" | "h" = "h",
): string => {
  // Match the part after "upload/" up to (but not including) the version or file.
  const regex = /(upload\/)([^/]*\/)?/;
  const replacement = `$1c_fill,${dimension}_${size}/$2`;
  return url.replace(regex, replacement);
};
