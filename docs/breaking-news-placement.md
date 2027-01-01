# Time-limited breaking news placement (S10-04)

The single row represents the current newsroom-selected alert. Editors set or replace it by article ID, a single-line 1–80-character label, and UTC start/expiry instants. Staff reads include a monotonic version; writes use that version, conflict on stale changes, and require an interactive human session with `news.publish`. An empty row is returned after clearing. Draft, withdrawn or deleted targets cannot be selected. Withdrawal and deletion clear only their own placement in the same transaction; republishing does not reinstate it.

- `GET /api/v1/admin/news/breaking`: stored placement, version and decision update time.
- `PUT /api/v1/admin/news/breaking`: `newsId, label, startsAt, expiresAt, expectedVersion`.
- `POST /api/v1/admin/news/breaking/clear`: `expectedVersion`.
- `GET /api/v1/public/news/breaking`: approved live title, slug (nullable; use canonical ID fallback), label, article ID and UTC interval, or `data: null`.

The public endpoint evaluates the live revision, not the working draft, and the half-open interval `startsAt <= database clock < expiresAt` in one SQL statement. HTTP, CDN and Vercel CDN responses are `no-store`. Writes revalidate the existing news cache tag after commit. No schedule worker is necessary for the alert's expiry. The UI work in #81 must independently bound client visibility by expiry (clear when timer resumes/after reload) and fetch this endpoint with no shared or rendered-page cache; do not embed a cached alert in static/ISR HTML. A SSR-only service route may be added later using its exact private allowlist, not a broader Access grant.

The additive migration creates a persistent singleton with RLS, read/column-only update to the existing restricted runtime, no INSERT/DELETE/DDL grant or direct Data API access. The rollout preflight accepts the exact previous 53-migration prefix; migration owner alone controls the ledger. Tests use an isolated loopback database and an internal explicit reference instant solely to assert start/end boundaries; HTTP always reads database time. See `news-breaking-placement.integration.test.ts` and HTTP examples. No provider, staged writes, or deployment is required.
