# Issue #87 local validation

Disposable local PostgreSQL with 55 migrations (no additional migration),
synthetic authors and stories, actual production Next build and Chromium.
16 browser assertions passed: profile biography, canonical, responsive layout,
pagination, empty/unknown/inactive profile, private fields and drafts excluded,
article byline, active sitemap, withdrawal from archive, deactivation and
text-only cached byline, and removal from sitemap. External image placeholders
are intentionally unavailable; no external media was uploaded. Fixture action
handler shadowed its helper on the initial diagnostic; corrected and rerun.
No staging data, credentials, hosted CI, deploy or DNS changed.
