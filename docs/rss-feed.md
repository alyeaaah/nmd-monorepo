# Canonical RSS feed (S10-01)

`GET /feed.xml` exposes up to 50 approved live stories, newest publication
first, using the news API's stable ordering and bounded plain-text excerpts.
The XML channel uses the public site origin; item GUIDs
(`urn:nmdc-feed:news:<id>`) remain the same after correction or slug update.
Canonical article links use the shared safe article-path builder. No working
revision or staff metadata is included. XML 1.0 characters and entity escaping
are handled explicitly. A contract violation or upstream miss fails with
HTTP 503, not a misleading successful partial feed.

The route returns RSS XML with `Cache-Control: no-store`. Its upstream request
uses the existing news-tagged Next Data Cache; publication, correction and
withdrawal invalidate the `news` tag using the existing revalidation flow.
If invalidation fails, the existing fallback cache window applies; a complete
previously cached result may persist until recovery, so monitor the existing
cache revalidation failure signal and follow the cache recovery runbook.
A fresh unavailable or malformed result returns 503. There is no separate RSS
cache to purge.

## Reproducible isolated verification

From the repository root with pinned Node 24 and pnpm 9.9.0:
```bash
pnpm type-check
# Set ONLY disposable/local fixture values:
export NEXT_PUBLIC_API_URL=http://127.0.0.1:18821 API_UPSTREAM_URL=http://127.0.0.1:18821
export NEXT_PUBLIC_PUBLIC_URL=http://127.0.0.1:15173 NEXT_PUBLIC_DASHBOARD_URL=http://127.0.0.1:5174
export NEXT_PUBLIC_GOOGLE_CLIENT_ID=fixture-client.apps.googleusercontent.test
export NEXT_PUBLIC_CAPTCHA_ENABLED=false NEXT_PUBLIC_CAPTCHA_SITE_KEY=fixture-site-key
pnpm --filter public-site build
python3 apps/public-site/scripts/rss-route-smoke.py
```

The standalone smoke uses a loopback synthetic API and actual Next production
server; does not use production credentials or live resources. Run the focused tests with the repository's Node/tsx runner:
```bash
(cd apps/public-site && node --conditions=react-server --import "$(node -p 'require.resolve("tsx",{paths:["../backend-api"]})')" --test tests/rss.test.ts)
```

