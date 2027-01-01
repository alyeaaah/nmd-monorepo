import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  if (process.env.NMDC_EDGE_ROUTING === "true") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Auth and query/preview pages are crawlable so noindex can be seen.
      // API and proxied CMS are not reader discovery surfaces.
      disallow: ["/api/", "/dashboard", "/dashboard/"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
