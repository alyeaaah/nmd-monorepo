import "server-only";

const STAGING_API_ORIGIN = "https://staging-api-internal.nmdc-feed.id";

// These are public read routes only. They are also independently restricted
// by the service-authenticated Cloudflare tunnel's private Caddy listener.
const readRoute = /^\/api\/v1\/public\/(?:catalog-settings|news(?:\/lead|\/slug\/[^/]+|\/\d+|\/authors(?:\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/profile)?)?|\/topics(?:\/(?:[a-z0-9]+(?:-[a-z0-9]+)*|eligibility\/check))?)?|news-categories(?:\/[^/]+)?|products(?:\/\d+)?|product-categories)$/;

export function publicApiRequest(url: URL, config: Record<string, string | undefined> = process.env): Pick<RequestInit, "headers" | "redirect"> {
  const id = config.NMDC_CF_ACCESS_CLIENT_ID?.trim();
  const secret = config.NMDC_CF_ACCESS_CLIENT_SECRET?.trim();
  const protectedOrigin = url.origin === STAGING_API_ORIGIN;
  const headers: Record<string,string> = { Accept: "application/json" };
  if (!id && !secret && !protectedOrigin) return { headers };
  if (!id || !secret || !protectedOrigin || url.username || url.password || !readRoute.test(url.pathname)) {
    throw new Error("Invalid staging API service authentication configuration");
  }
  headers["CF-Access-Client-Id"] = id;
  headers["CF-Access-Client-Secret"] = secret;
  // The service credential may never follow an upstream redirect.
  return { headers, redirect: "error" };
}
