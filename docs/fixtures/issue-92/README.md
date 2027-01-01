# Issue #92 — public topic archives

The public archive resolves an active topic by stable slug, then reads only
approved live revisions linked to its ID. Relation existence returns unique
stories, not a row per tag. Counts and rows share one repeatable-read snapshot;
withdrawal and deactivation take effect on the next no-store request.
Frozen published tag labels are retained. One bounded current eligibility
request determines which tags link to an archive; an unavailable/inactive
topic stays plain text. Draft tags cannot appear on the archive or reader page.

- Fresh disposable PostgreSQL with 56 migrations unchanged, seed, preflight,
  restricted ACL smoke. Focused archive/review/withdrawal: 3/3, including
  overlapping tags, unique 12+1 pages, draft revision privacy, exact DB order,
  empty active topic, no IDs, bounded eligibility, withdrawal and deactivation.
- Broad backend: 69 passed, 40 gated integration checks skipped; relevant
  database suites ran separately as above. Public helper/SSR allowlist: 4/4.
- Type-check 5/5; Next production build; actual Chromium browser 19/19,
  including reload/Back pagination, canonical, mobile, text-only retired topic,
  still-active second link, and sitemap removal.
- Synthetic local data only; external example images intentionally do not load.
  No staging/production changes, hosted CI, actual users or provider requests.
- SSR private Caddy allowlist extension is separately required before staging
  promotion (see docs/vercel-staging-frontends.md). Sitemap maximum five
  collections/45,000 dynamic URLs plus static; split warning at 4,000 topics.
