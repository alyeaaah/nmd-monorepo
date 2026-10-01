const imageResizerDimension = (url: string, size: number = 300, dimension: 'w' | "h" = "h"): string => {
  // Regex to match the part after 'upload/' and before the version or filename
  const regex = /(upload\/)([^/]*\/)?/;

  // Replacement string with size parameters
  const replacement = `$1c_fill,${dimension}_${size}/$2`;

  // Perform the replacement
  return url.replace(regex, replacement);
}
export {
  imageResizerDimension
};
