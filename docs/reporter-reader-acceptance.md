# Reporter-to-reader acceptance rehearsal (#23)

This is a repeatable QA entry point for the [NMDC Feed PRD](prd.md#launch-checks-and-measurement),
using the actual NMDC CMS, API, and built public site on a local scratch
PostgreSQL cluster. It is not a production test, deployment, or a hosted CI
workflow. The [cache recovery runbook](public-cache-recovery.md) describes
the separate freshness checks.

## Safe local environment

- Start from a clean checkout with Node 24, pinned pnpm 9, the repository's
  dependencies installed using the frozen lockfile, and a local Chromium
  compatible with Chrome DevTools Protocol. Set `CHROME_BIN` to its path
  where needed. Set `JOURNEY23_FIXTURE_FONT` to a readable local TTF if
  the Linux DejaVu Sans default is unavailable. The synthetic Next build
  uses its mocked Google-font response hook (no font network traffic);
  this does not verify production typography. Browser port 9293 and
  application ports 4185 (CMS), 8185 (API), 5173 (public Next) must be
  free on the local test computer.
- Use a dedicated **disposable** PostgreSQL cluster on `127.0.0.1`, with a
  local admin role that can create/drop disposable databases and administer
  scratch schema grants, and a separate `app_role` with LOGIN,
  NOSUPERUSER and NOBYPASSRLS. Both URLs must name the same loopback host,
  explicit port and maintenance database `postgres`. Use fixture-only
  credentials; never use a tunnel to a live database or existing customer
  project. The runner rejects nonloopback or alternate-host URLs and
  explicitly checks the runtime role.
- Run in an isolated workspace, not a production checkout or active dev
  session. The runner constructs a synthetic environment instead of
  inheriting application credentials, configures only loopback origins,
  uses fake storage/signing and disables outbound provider access in the
  browser. No actual email, CAPTCHA, analytics or storage service is used.

Example, using the credentials for your **own local scratch cluster** (fill
these values locally, do not save passwords in the repo):

```sh
export JOURNEY23_ADMIN_URL='postgresql://<scratch-admin>:<scratch-password>@127.0.0.1:55443/postgres'
export JOURNEY23_APP_URL='postgresql://app_role:<scratch-app-password>@127.0.0.1:55443/postgres'
export CHROME_BIN=/path/to/local/chromium
export JOURNEY23_OUTPUT=/tmp/nmdc-journey23-evidence
node apps/backend-api/scripts/reporter-reader-journey.mjs --full
```

Omit `--full` for the two focused journeys only. The full mode additionally
runs forced type-check, dashboard unit tests and the backend package's full
test command serially (same test files, one disposable DB so fixtures do not
race). The runner builds the real Vite CMS with all three canonical URLs
explicitly configured, then builds the Next production app against each
newly-created fixture API. Tests use the normal migration/seed/preflight
and scratch runtime-role grants. No manual database repair or schema
bypass is part of either run.

## What is asserted in each fresh journey

1. Browser reporter saves a title-only draft. Direct public list, search,
   ID and slug refuse it; anonymous Next home/search/detail/sitemap
   exclude it. Invalid submission and unauthorized approval leave it private.
2. Reporter fills the draft, performs the real CMS storage sign/upload/finalize
   flow against a loopback fake provider, and saves cover alt text and credit.
   The real API persists the verified media identity. Reporter submits;
   publisher reviews exact saved snapshot, returns private feedback; reporter
   saves/resubmits and publisher accepts the explicit human approval dialog.
3. Publisher selects lead, and the actual anonymous browser discovers the
   approved story via homepage lead, section and filtered search. The
   reader follows the article link and verifies canonical URL, image credit
   and alt text; direct API records dates and version.
4. Reporter saves a material correction and submits for review. Stale
   publisher and unauthorized reporter approvals are rejected without
   modifying the live version. Warm reader routes retain the original until
   a publisher explicitly approves the exact new revision. Check corrected
   content and visible correction note; original canonical and first
   publication date unchanged, modified date advances.
5. Failed/unauthorized withdrawals preserve the approved version; publisher
   uses version-pinned withdrawal confirmation. The same warmed anonymous
   home, section, search, slug, numeric ID and sitemap remove the article.
   Origin returns 404; the working draft and exactly one withdrawal audit
   event remain recoverable.

The browser consumes actual production application interfaces and uses
fresh independent reporter/publisher/anonymous browser contexts.
The test waits for the CMS save's actual navigation back to the list **and**
persisted revision, rather than navigating away while a dirty form still
has unsaved changes. Unexpected before-unload dialogs and runtime failures
fail the test; no auto-confirmation of discard, skipped authorization check,
forced publish, or database edit is used to pass it. Browser diagnostics
are recorded as redacted runtime, dialog and protocol categories. Only a
known invalid-interception protocol response with the same canceled
network request and session can be classified as a navigation cancellation;
all uncorrelated errors fail. Polling tolerates an absent document body
during navigation without throwing its own test-side exception.

## Evidence, limits, cleanup

Each run has finite API/browser wait deadlines and separate output logs
plus synthetic screenshots (no real account, credential, or reader
data). The runner fails on a nonzero build, test or journey exit. A passing
run reports each step and final successful cleanup. The runner creates
only random `journey23_*` database names, removes its own database after
each completed or failed run, and terminates its spawned local services
and browser profile. Stop the scratch PostgreSQL server separately when
done. If you must interrupt the run, verify only the generated scratch
databases were removed; never drop unrelated databases. Without
`JOURNEY23_OUTPUT`, evidence is written to a new temporary directory.

This verifies the launch editorial journey on synthetic data, not
distributed-cache SLO, real provider delivery or production accessibility.
Review the [roadmap acceptance criteria](https://github.com/alyeaaah/nmd-monorepo/issues/23)
and retain evidence when the staged code changes. Do not treat earlier
fixture results as proof of a new build or production readiness.


### Verified rehearsal snapshot

Two independent generated databases each completed 24 browser/API checks.
Both reported zero unexpected dialogs, runtime exceptions, protocol
errors and correlated cancellations. Both scratch databases were removed
by the runner. The full suite passed 93/93 backend, 83/83 dashboard,
forced type-check 5/5 and fresh migration/seed/preflight. Both local
production builds passed using the synthetic fixture fonts.

Earlier diagnostics established two test-harness defects (external font
fetch and a card selector that incorrectly expected link text rather than
its accessible label). A subsequent run completed the substantive journey
but failed its undifferentiated final browser guard. The owner authorized
one additional diagnostic: the final instrumented paired run passed, with
no unexpected errors. The earlier guard failure had no detailed diagnostic,
so we do not attribute it to a confirmed application defect or claim it
was merely a canceled request. No live database, production provider or
hosted CI was used.
