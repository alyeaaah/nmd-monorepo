# S12-04 integrated video QA

## What is covered

Actual built CMS, Next reader and API using an isolated disposable PostgreSQL
database. Synthetic verified cover assets and local browser interception model
both an unavailable video and a blocked request. No provider credentials,
external upload, live provider contact, paid account or deployment.

Reporter reopens a draft with missing caption attestation, reads the exact
saved preview, and cannot submit until metadata is complete. The server also
rejects an incomplete submission and reporter self-approval. An unauthenticated
request cannot preview revisions. Human editor approves, and the reader can
read the transcript and article without ever consenting to a player request.
Keyboard load contacts only the intercepted synthetic provider, blocked/missing
media leave readable content. A proposed replacement remains private both in
the API and SSR; approval of a stale revision is rejected; exact approval
switches the visible snapshot. A newly approved video does not inherit a
previous player load or persistent consent.

## Cache-boundary regression discovered

The original composed test demonstrated that database withdrawal and a 404
from the public API were insufficient when Next article detail retained a
tagged cached response and the cache-refresh credential was unavailable.
The updated detail loader is request-memoized but does not use shared
persistent caching; both slug and numeric API detail responses set no-store
headers (including CDN variants). Metadata and article render share one
fresh request, rather than rendering potentially withdrawn content.
News lists retain their existing tagged caches, so an old **summary** can
still need the normal invalidation/expiry; the detail URL will not return
the withdrawn transcript or player on a new request. Already loaded browser
tabs cannot retroactively remove content already delivered. This change
trades one fresh, bounded detail request per page load for immediate
withdrawal safety. No database migration or external cache service change.

## Repeatable commands

Run in disposable development/CI environment, with `DATABASE_URL` and
`DIRECT_URL` targeting localhost PostgreSQL and an empty, test-only
`issue95_<suffix>` database. Use restricted runtime `app_role`; never put
staging/production credentials into the fixture.

```sh
export NODE_ENV=test RBAC_TEST_DATABASE=1 DB_RUNTIME_ROLE=app_role DB_SSL=false
export PUBLIC_SITE_URL=http://127.0.0.1:5173
export REVALIDATE_SECRET=synthetic-video-qa-revalidation-only-95
unset REVALIDATE_UPSTREAM_URL REVALIDATE_VERCEL_BYPASS_SECRET
export VITE_API_URL=http://127.0.0.1:8185
export VITE_PUBLIC_URL=http://127.0.0.1:5173 VITE_DASHBOARD_URL=http://127.0.0.1:4185
export NEXT_PUBLIC_API_URL=http://127.0.0.1:8185 API_UPSTREAM_URL=http://127.0.0.1:8185
export NEXT_PUBLIC_PUBLIC_URL=http://127.0.0.1:5173
export NEXT_PUBLIC_DASHBOARD_URL=http://127.0.0.1:4185 DASHBOARD_UPSTREAM_URL=http://127.0.0.1:4185
# Supply only disposable fixture JWT/Cloudinary values and test-only captcha settings.
pnpm --filter backend-api prisma:migrate:deploy
pnpm --filter backend-api prisma:seed
pnpm --filter backend-api prisma:preflight --require-migrated
pnpm --filter backend-api test:smoke
pnpm type-check
pnpm --filter internal-dashboard test
pnpm --filter internal-dashboard build
pnpm --filter public-site build
CHROME_BIN=/path/to/chromium RUNNER_TEMP=/tmp/issue95-evidence \
  node apps/internal-dashboard/scripts/news-video-qa-smoke.mjs
```

The runner starts the loopback fixture, CMS and reader, then cleans up child
processes and the ephemeral Chromium profile in `finally`. The fixture
rejects non-disposable database names, non-loopback URLs and non-fixture
cache credentials. Synthetic HTTPS posters are fulfilled locally, and any
other HTTPS is rejected or returned as a synthetic missing-media response.
Drop the disposable test database after closing all test connections; verify
the database **name, owner and loopback host** before running `dropdb`.
Do not remove real database records or use a hosted provider.

## Observed results, 2027-01-01

- Fresh 58-migration database, seed, exact ledger and runtime ACL smoke passed.
- Type check 5/5; CMS unit tests 98/98; CMS and Next production builds succeeded.
- Integrated actual CMS/API/Next Chromium final run 20/20.
- Before the fix the exact integrated withdrawal assertion failed even though
  the restricted API returned 404. After the fix both warmed reader URLs
  independently returned **404**, with no replacement transcript, video ID
  or player markup, even when the synthetic cache refresh was disabled.
- Actual browser checks included missing caption readiness and server gate,
  writer self-approval/withdrawal rejection, anonymous preview rejection,
  human CMS approval, mobile width, no provider request without reader
  choice, keyboard playback on intercepted provider, blocked/missing
  media, private correction hidden, stale approval rejection, post-approval
  revision, no inherited player activity, and published text/gallery regression.
- Initial test harness needed to wait for the outgoing animated preview
  form to unmount before typing and use keyboard attestation. Its corrected
  rerun reproduced the real stale-cache defect; the final code rerun passed.
- Synthetic screenshot `video-qa-reader.png`: approved transcript and
  article remain readable when player cannot load.
- Additional backend focus suite (gallery, exact human review, withdrawal):
  3/3 passed. Broad backend run: 70 passed, 42 opt-in integrations skipped
  (covered relevant scenarios with focused/browser runs), zero failures.
- Cleanup verified: four disposable `issue95_*` fixture databases from the
  iterations were owned by the local fixture owner and removed; PostgreSQL
  and browser/server child processes stopped. No staging/production DB touched.
