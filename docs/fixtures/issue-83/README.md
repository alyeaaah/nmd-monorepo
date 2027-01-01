# Issue #83 – scheduled publication evidence (synthetic)

These screenshots depict a local-only, synthetic story in a 390px browser. No staging or production data was used.

- `schedule-mobile.png`: local date/time, IANA time zone, UTC preview and independent human approval/schedule action.
- `schedule-requires-review.png`: applying an AI suggestion creates revision 2 in Draft, with no schedule action and no public release.

Verification: Node 24, pnpm 9, actual Vite production build, isolated PostgreSQL fresh 53-migration schema and restricted runtime role. `pnpm type-check --force` 5/5; `pnpm --filter internal-dashboard test` 93/93; backend schedule integration 2/2; `node apps/internal-dashboard/scripts/news-schedule-ui-smoke.mjs` 19/19 browser assertions, including DST gaps/folds, exact UTC conversion, keyboard confirmation, double-click single write, pending metadata and staff-only queue, cancellation, failed write recovery, actual grant revocation, AI replacement stale decision, and no unexpected public visibility. The final browser run succeeded after earlier fixture harness errors and a permission-cache-remount recovery fix.

The browser harness requires test-only loopback DB and fake AI provider; follow its script header. No hosted CI or runtime scheduler was activated. The hosted release rehearsal is separate.
