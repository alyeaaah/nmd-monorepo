import type { ImageLoaderProps } from "next/image";

/**
 * next/image loader that lets Cloudinary do the work Next's optimizer would
 * otherwise do (and bill as Vercel image optimizations): format negotiation
 * (AVIF/WebP), quality and width. Non-Cloudinary sources pass through as-is.
 */
export default function cloudinaryLoader({ src, width, quality }: ImageLoaderProps) {
  if (!src.includes("res.cloudinary.com") || !src.includes("/upload/")) return src;
  const transform = ["f_auto", `q_${quality ?? "auto"}`, "c_limit", `w_${width}`].join(",");
  return src.replace("/upload/", `/upload/${transform}/`);
}
