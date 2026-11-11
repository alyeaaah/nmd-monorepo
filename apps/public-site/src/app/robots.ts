import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Sign-in flows, share redirects and the API have nothing to index.
      disallow: ["/auth/", "/share/", "/api/"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
