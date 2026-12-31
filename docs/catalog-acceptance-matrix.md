# Catalog visibility and data preservation — S06-08 (#67)

**Scope:** local acceptance of [#67](https://github.com/alyeaaah/nmd-monorepo/issues/67) in
[story #34](https://github.com/alyeaaah/nmd-monorepo/issues/34).
This is not a production rollout, a live data migration, a deployment, or
approval to remove a route. The NMDC Feed database is new and empty at launch;
all records and accounts below are synthetic. The [PRD](prd.md#optional-general-product-catalog),
[catalog visibility contract](catalog-visibility.md), and [authenticated feed](open-product-list.md)
define behavior.

## Repeatable local rehearsal

Use Node 24, the pinned pnpm version (9.9.0), local Chrome/Chromium, and an **isolated
local PostgreSQL cluster with no production data**. Do not use a database reached
through an SSH tunnel, Supabase, a shared development database, or any hosted
database. The local cluster must have NOLOGIN `anon` and `authenticated` roles,
and a LOGIN `app_role` without SUPERUSER or BYPASSRLS. The disposable cluster's
maintenance/owner login must be able to create/drop databases and grant the
permissions required by the migration. Do not reuse production credentials.
Use the `postgres` maintenance database at literal `127.0.0.1`; the runner
validates the host, port, database name, and application role before creating
any database. The generated names have a guarded `catalog67_<random>_...`
prefix and are the only databases the runner can drop.

From repository root, after installing dependencies:

```sh
pnpm install --frozen-lockfile

# Local scratch cluster examples only. Substitute your disposable local
# port/owner credentials. Do not paste connection strings into GitHub or logs.
export CATALOG_MATRIX_OWNER_URL='postgresql://local_test_owner:local_test_password@127.0.0.1:55443/postgres'
export CATALOG_MATRIX_APP_URL='postgresql://app_role:local_test_password@127.0.0.1:55443/postgres'
export CHROME_BIN=/path/to/local/chrome
export CATALOG_MATRIX_OUTPUT="$PWD/.catalog-matrix-evidence"
node apps/backend-api/scripts/run-catalog-acceptance-matrix.mjs
```

The runner asserts the required local roles, refuses occupied loopback ports
8185 (API), 4185 (CMS), 5173 (public), and 9288 (Chrome CDP), and uses test-only
provider, JWT, revalidation and browser build configuration. The runner:

1. Builds shared schema / regenerates Prisma and creates a separate fresh
   test-suite DB. It runs migration deploy, seed, preflight, and a no-op
   redeploy, then `pnpm type-check --force`,
   `pnpm --filter backend-api test`, `pnpm --filter internal-dashboard test`,
   `pnpm --filter internal-dashboard build`, and `pnpm --filter public-site build`.
   It drops the suite DB.
2. Creates an independent fresh DB for run 1, applies migrations, seed,
   preflight/no-op, and starts a **real** API, built CMS and Next production
   process with a local fake storage adapter. No storage or SMTP provider is
   contacted; browser external HTTPS requests are intercepted/blocked.
3. Executes the matrix below using separate browser sessions and real HTTP
   requests. A distinct synthetic publishing editor approves an exact
   submitted version; a reporter and administrator are deliberately denied
   self/publication approval. Each run verifies the non-superuser,
   non-BYPASSRLS runtime role. Captures fixture IDs and sanitized screenshots.
4. Stops fixture/server/browser processes, drops only the generated DB, and
   repeats the complete matrix on another new DB. On interruption or failure,
   teardown still attempts to stop processes and drop only databases created
   by this run. In the disposable cluster the temporary SELECT revocation is
   restored by the fixture or eliminated when its database is dropped.
   Check the runner's final cleanup line; if a generated DB remains, stop
   local test processes and remove only that exact generated DB in the
   isolated local cluster. Do not run cleanup against live data.

Output is ignored by Git. `--matrix-only` reruns the two matrix databases
using already-built local apps; it is a debugging option, not standalone
completion of the required full test/build commands.

## Matrix and expected results

Fixture: one eligible active published **general** product, one inactive
published record, one general draft, one historical published medicine
(ineligible and retaining synthetic raw clinical sentinel values), and two
product categories. One synthetic verified asset is deliberately shared by an
existing product-image placement and an approved news cover. Record exact
product IDs, image row IDs/public IDs/URLs, category assignments, publication
and eligibility state, descriptions, historical clinical fields, timestamps,
asset row and original news/revision/reference rows. No new product is
automatically made eligible or migrated as part of a toggle.

| Phase | Reader / anonymous | Reporter / human publisher | Product editor | Interactive administrator |
| --- | --- | --- | --- | --- |
| Initial OFF and ON | Settings read is public; private admin settings/feed denied (401). ON listing/detail/category filters, navigation/footer/homepage/XML contain only the eligible product. Draft, inactive and historical direct public URLs are 404. | Reporter may see news but not catalog or admin settings. Reporter submits a draft with the shared asset, distinct interactive publishing editor approves exact revision. Anonymous news detail is readable. | ON list/detail/assignment reads and authenticated legacy feed available within grants; no admin setting permission. | Only administrator can confirm setting toggle. Reporter, publisher and product editor cannot GET or PUT admin settings. Administrator cannot approve this news revision. |
| Warm ON → OFF | Actual HTTP 404/noindex for catalog deep links (not just not-found text), no public product/category request, no catalog navigation/footer/cards/XML; warm native catalog click and Back reload fresh news-only SSR. | News and editorial upload/sign/finalize/registry remain available. Reporter creates/submits new story with freshly finalized editorial image; distinct human approval and public detail succeed. | Previously open dirty form preserves text but disables saving/queries; new routes blocked. ON-issued uploaded product media cannot finalize while OFF, before provider lookup/read/deletion or additional upload. Authorized direct product, category, media, legacy and general mutations return deterministic no-store 404; unauthorized credentials retain 401/403 before gate. | OFF verified via actual settings UI. Direct product/category UI routes unavailable. Simulated failed cache purge cannot produce stale public catalog output. |
| Restore ON | Eligible item and numeric deep links/sitemap recover. Newly approved news still present. | Continued newsroom permission and review behavior. | Dirty admitted form resumes without overwriting the saved row. Compare exact fixture rows and shared asset/reference snapshot with pre-OFF values. Current signed upload may finalize while ON without attaching it; never delete shared object. | Actual UI setting persists ON. Data and grants unchanged. |
| Settings failure / recovery | Revoke SELECT only on the fixture DB's setting table to simulate real lookup denial. New SSR catalog pages are 404/noindex, XML excludes product and news remains accessible, zero product requests. Restore SELECT and verify recovery. | News remains available; publish another exact reviewed revision after recovery. | Direct reads and mutations fail closed; compare original snapshot unchanged. | Runtime catalog gate refuses access on real settings read failure. No live role or data changes. |

Previously delivered pages and known public storage URLs cannot be revoked by
a setting. An already-open browser document may require a fresh navigation or
reload; the matrix separately evaluates a warmed native catalog link, browser
Back, and actual HTTP responses. It does not claim instantaneous cross-tab
erasure or add polling to the public site. The synthetic provider rejects
destruction; signed media and shared image usage are checked without contacting
Cloudinary.

### Authenticated feed disposition

On 2026-12-31 at 22:42 WIB, the maintainer confirmed **no external consumers**
and agreed to planned retirement of `/api/v1/open/products` (decision
recorded in [PR #150](https://github.com/alyeaaah/nmd-monorepo/pull/150) and
its documentation-only commit
`239a5b3d90afb824b77f8308b98446c6a9b77a9e`). This answers the owner inventory
question in #64; it is not a production traffic audit. In the current
compatibility window the matrix verifies the exact authenticated legacy
contract ON (including old clinical DTO/filter and permission) and deterministic
OFF/unavailable denial before catalog access. A separate versioned removal
change and release review remain, not part of this QA rehearsal. If a consumer
appears before removal, halt and agree a migration plan. No new exposure of
clinical content, credential rotation, actual route removal or production
cutover is authorized here.

## Recorded rehearsal — 2026-12-31

- Two independent disposable fixture databases, each freshly migrated, seeded,
  preflighted and redeployed no-op: **132 explicit integrated API/browser
  checks per run (264 total)**, plus awaited navigation and UI assertions.
  Three separate human-reviewed synthetic stories per run: ON, OFF, restored ON.
  Exact original product/category/image/legacy fields and shared news/asset
  placement snapshots matched across both runs; zero provider deletions.
- Full separate suite: **95 backend tests, 78 dashboard tests, 5/5 workspace
  type-check, both production builds**; 41 fresh migrations and no-op on
  each of the three DBs. No skipped required checks. The fixture runner
  dropped all three generated databases and stopped all local services.
- Evidence: `run-1/matrix.log`, `run-2/matrix.log`, migration and preflight
  logs, suite/build/type-check logs, and synthetic reader/CMS screenshots in
  each run's browser folder. The logs include expected simulated lookup and
  revalidation failures; the matrix catches these and verifies fail-closed
  behavior. Do not distribute local tokens, connection strings, browser
  profiles or user/production records.
- The exact #67 implementation and evidence are review-ready for staging;
  actual owner integration and the complete #34 staging checklist are
  distinct. Production release still requires the separate removal/release
  review noted above.

Sources: [runner](../apps/backend-api/scripts/run-catalog-acceptance-matrix.mjs),
[loopback API fixture](../apps/backend-api/tests/catalog-matrix-browser-fixture.ts),
[browser/API matrix](../apps/internal-dashboard/scripts/catalog-acceptance-matrix.mjs).
Existing lower-level validation remains in the #64 catalog availability,
#65 assignment, #66 public catalog and editorial review/media suites.
