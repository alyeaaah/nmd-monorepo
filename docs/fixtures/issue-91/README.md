# Issue #91 verification

- Synthetic HTTP request fixture: `apps/backend-api/tests/news-video.integration.test.ts`.
- Run against disposable loopback Postgres with restricted `app_role` after
  applying all migrations and seeding. Fixture rejects non-loopback or
  non-`issue91_` DBs. No provider/webhook connections are made.
- Test valid and incomplete drafts, unknown/unsafe structured fields, cover
  mismatch and unregistered image, human submit/approve, preview, private
  correction, stale approval, omission preservation, withdrawal/republication,
  list boundedness, text/gallery compatibility, failed due-time revalidation,
  sanitizer rejecting raw embeds.
- Actual YouTube rendering, caption verification and client playback failure
  are separate S12-02/03/04 tasks, not claimed here.

Observed in local cloud on 2027-01-01:

- Fresh 58-migration database: migration, seed, ledger preflight and runtime ACL/rollback smoke passed.
- Migrating a separate clone of the exact 57-migration prefix preserved all 54 existing revision IDs, versions, status and content (digest matched); all new video values remained SQL NULL. Postflight and ACL smoke passed.
- Focused real HTTP/database suite: 5/5 passed, including existing gallery, human approval and withdrawal regressions.
- Broad backend suite on the isolated DB with integration opt-in disabled: 70 passed, 42 skipped, 0 failures; DB-gated scenarios are represented by the focused run. An initial broad invocation without a running database failed two DB-dependent unit assertions; rerun against the disposable database passed.
- Type-check: 5/5 workspaces.
- Next.js production build succeeded with synthetic loopback URLs and mocked fonts. Earlier build setup failures (read-only telemetry path, absent fixture env) were corrected; no live API or provider call was made.
