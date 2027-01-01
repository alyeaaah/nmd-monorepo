# Legacy source cleanup (#68)

NMDC Feed is a general news portal. NMDC CMS is its editorial system. The catalog is optional and exposes only approved general product information. This change removes source-only examples, not records.

## Inventory and decisions

| Asset or surface | Trace and disposition |
| --- | --- |
| `apps/public-site/src/data/products.ts` | Seven hard-coded inherited medicine examples (clinical claims, dosage and warnings). No runtime import or re-export; the only outside reference was a PRD link. Deleted; no product IDs, image metadata or records modified. |
| `apps/public-site/src/components/landing/ExternalProducts.tsx` | Unused legacy external-product component, with no imports or re-exports. Deleted. Actual catalog queries, alternate product detail types, and the approved public product DTO are retained. |
| Product `.http` examples and confirmation-modal sample | Replaced inherited medicine-specific examples with synthetic neutral examples; local-only token placeholder. Keep legacy API compatibility and general product rollout separate. |
| News and contact copy | Neutral news metadata/heading and factual professional profile/access description. NMD access links, route and staff login are intentionally unchanged by #68. The owner confirmed professional NMD retirement in #69, and public signup stays available with administrator approval in #70; those changes belong to their own PRs. Medical-advice policy disclaimer is intentional, not sample copy. |
| Static PNG/SVG/ICO assets | Public assets are current NMDC icons and the neutral `portal-illustration.svg` used for both catalog and professional routes. The root `logo.png` is current NMDC Feed artwork, not a legacy sample; retained as brand source. No unreferenced obsolete medicine image found. |
| Redirects and historical migration references | Retained the two `/about/dexa-*` redirects and migration/runbook context deliberately. They are not displayed sample content. |
| Test fixtures | Retain synthetic fixtures and explicit legacy-regression sentinels in test-only files. Neither should be bundled as runtime fallback. |
| Database and media | No production inventory or customer record inspection; no updates/deletions, no provider requests, no upload-ID rewrites. Before launch, editorial owner reviews existing product eligibility, story/category/author metadata, image/credit rights and publication status if any records are imported. No bulk relabel or automatic reclassification. |

## Local acceptance

Build the public site with the local fixture configuration (same settings as the existing navigation-browser-smoke script). Run the smoke script from repository root with the fixture OFF then ON in separate builds using `NEXT_PUBLIC_TEST_SHOW_PRODUCTS=0` / `1`. It starts a synthetic local API behind a 503 switch, starts the built Next server, verifies direct API outage, homepage/archive/catalog with no legacy or fabricated content, intentional redirects and neutral metadata, then restores the API, revalidates and verifies the same news/product IDs and uploaded synthetic image bytes. No external service or live data.

```sh
export NEXT_PUBLIC_API_URL=http://127.0.0.1:8081 API_UPSTREAM_URL=http://127.0.0.1:8081
export NEXT_PUBLIC_PUBLIC_URL=http://127.0.0.1:5173 NEXT_PUBLIC_DASHBOARD_URL=http://127.0.0.1:5174
export DASHBOARD_UPSTREAM_URL=http://127.0.0.1:5174
export NEXT_PUBLIC_GOOGLE_CLIENT_ID=fixture-client.apps.googleusercontent.test
export NEXT_PUBLIC_CAPTCHA_ENABLED=false NEXT_PUBLIC_CAPTCHA_SITE_KEY=fixture-site-key
export NEXT_PUBLIC_TEST_SHOW_PRODUCTS=0
pnpm --filter public-site build
node apps/public-site/scripts/legacy-source-cleanup-smoke.mjs
# Repeat with NEXT_PUBLIC_TEST_SHOW_PRODUCTS=1 and a clean local build.
```

Run `pnpm type-check` and the existing local browser route-matrix/sitemap checks with both catalog states. The staged provisional catalog returned a Next error on API outage when enabled; #66 supplies the reviewed improved catalog fallback. In either case #68 requires zero sample records in outage, not an invented catalog result. The independent change must not disrupt #66 and #67; test both once integrated.
