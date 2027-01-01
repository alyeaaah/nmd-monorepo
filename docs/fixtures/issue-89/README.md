# Issue #89 — revision-bound topic tags

- Topics are separate from sections. Normalized names are unique (Unicode NFKC,
  whitespace normalization, case folding); stable slugs are explicit and immutable.
- Publisher sessions manage topic definitions. Active topics can be selected by
  staff using keyboard-accessible checkboxes. Max ten unique topic IDs.
- Assignments are insert-only per revision; each carries the topic slug and
  display name as a snapshot. Omitted assignments carry forward, and an explicit
  empty array clears them. Deactivation blocks new assignments and approvals
  (including the scheduled release path), but historical approved tags stay
  unchanged. Withdrawal preserves history and remains available even if retired.
- Reader responses expose approved tag labels/slugs only; no internal topic IDs.
  Topic archive navigation is not in this task.
- Fresh disposable local PostgreSQL, 56 migrations, seed, checksum/inventory
  preflight and restricted role ACL smoke; topic unit and API integration,
  existing news review and withdrawal all passed (4/4), including deactivation before a scheduled release (job failed closed, unpublished). Broad backend suite: 69 passed, 39 environment-dependent integration checks skipped; focused database checks ran separately.
- CMS unit tests 95/95, type-check 5/5, Vite and Next production builds.
  Actual Chromium/mobile browser 8/8: publisher creates topics; reporter
  cannot manage; keyboard multi-select, responsive layout, draft privacy,
  approved public tags without IDs, reader rendering and old live tags
  retained while editing a new working revision.
- First diagnostic used stale compiled shared schema; rebuilt and repeated
  the API check. Broad test initially had no fixture DB running; rerun against
  the isolated database. No staging, production, real users or provider writes.
- Before promoting, review migration 56 alongside its prerequisite 55 and
  preserve the exact applied migration history. Never apply an unreviewed
  combined candidate to staging. Note separate scheduler timezone PR #191
  overlaps the news service; reconcile both semantics and repeat tests.
