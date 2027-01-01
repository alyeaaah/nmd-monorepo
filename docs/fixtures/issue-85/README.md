# Issue #85 verification

- Fresh disposable migration 57, seed, checksum/inventory preflight,
  restricted ACL and projection-pointer parity. Focused real PostgreSQL API:
  4/4 (new body-only terms, punctuation/accents, encoded/raw and numeric/literal
  decoding, category and sort, bounded response, rejected q/page, exact approval,
  private drafts/working edits and withdrawal; prior search/review tests).
- On a clone of an actual synthetic 56-migration database, the prefix
  preflight, migration 57, final preflight and DB smoke all passed. Backfill
  found a deliberately seeded encoded numeric-accent live article, not the
  private draft. Reproduce with a local DB named `issue85_backfill_<digits>`
  at the exact prior migration prefix, `backfill-seed.sql`, migration deploy,
  then the two SELECT assertions and smoke.
- Query-plan fixture `apps/backend-api/tests/news-search-plan-fixture.ts`
  runs only with both database URLs on loopback and an `issue85_` database
  under NODE_ENV=test. It inserts 5,000 synthetic stories, flushes the bulk
  insert's GIN pending list, compares actual indexed/forced sequential plans
  (forced switches in a rolled-back local diagnostic transaction only). The
  first bulk experiment before pending-list flush chose a seq scan; after
  normal VACUUM/ANALYZE GIN was chosen and the selective plan improved.
  See query-plan.json. Existing live release backfill builds the index after
  inserts to avoid that initial pending-list issue.
- No hosted workflow, staging, main, live database, user or provider writes.
- Final root type-check 5/5 and actual Next production build passed. Broad
  backend suite 69 passed, 41 DB-gated tests skipped; relevant DB suites
  executed separately. Actual Chromium body-search reader 8/8 incl category,
  pagination/reload, body-only match, and fresh withdrawal without configured
  revalidation. The first raw SSR HTML assertion matched literal text around
  React comment delimiters; Sol Light diagnostic confirmed the harness issue.
  Repeated with independent API total/empty page and visible reloaded DOM,
  both verified removal.
