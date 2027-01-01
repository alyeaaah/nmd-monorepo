# Launch cross-app regression matrix (#76)

This is a release gate, not a production readiness claim. Use disposable local PostgreSQL with the non-bypass `app_role`, synthetic accounts, synthetic storage and mail fixtures, and actual local builds of NMDC CMS and NMDC Feed. Never run these rehearsals against a live database or a real mail/storage service.

## Required roles and coverage

Expected CMS routes (direct URL and visible navigation, at 1400px and 390px) and API responses:

| Role | Overview | News | Media | Products/category ON | Settings | Public accounts | Staff/roles |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Anonymous reader | Redirect to login | Redirect | Redirect | Redirect | Redirect | Redirect | Redirect |
| Reporter | Allow | Allow | Allow | Deny | Deny | Deny | Deny |
| Publishing editor (publishing_editor only) | Deny | Allow | Allow | Deny | Deny | Deny | Deny |
| Catalog editor | Allow | Deny | Deny | Allow | Deny | Deny | Deny |
| Inactive staff with old session | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| Administrator without news.publish | Allow | Allow | Allow | Allow | Allow | Allow | Allow |

News category management requires its own category grants (administrator only in this fixture); it is not implicitly granted to reporters or publishers. The publisher's lack of an overview grant is intentional in this fixture, not a defect. Administrator is not inherently a publishing editor. Direct administrative API calls must return 401 when unauthenticated, 403 for missing privileges, and 200 on allowed reads. With catalog OFF, otherwise-authorized catalog reads return 404 and navigation hides both product routes; unrelated newsroom routes remain usable. A denied direct route must not reveal authorized content. Public reading is anonymous. Public account approval is separate from staff grants. Retired professional routes must not return usable profile or review data; `/nmd-access` is an intentional noindex retirement information page, not a redirect.

## Reproducible runs

On an exact candidate or integrated checkout, use Node 24 and the pinned pnpm, install from the frozen lockfile, and generate Prisma. Run type-check, serial backend unit/integration tests against a fresh test DB, dashboard tests, and build both apps. For the catalog runner, supply the explicit loopback maintenance database URLs defined in [catalog acceptance](catalog-acceptance-matrix.md); the runner creates and drops fresh databases. With a local Chrome and test-only font fixture:

```sh
pnpm --filter @repo/shared-schema build
pnpm --filter backend-api prisma:generate
pnpm type-check --force
pnpm --filter backend-api test
pnpm --filter internal-dashboard test
pnpm --filter internal-dashboard build
pnpm --filter public-site build
# Set CATALOG_MATRIX_OWNER_URL and CATALOG_MATRIX_APP_URL to the local
# maintenance /postgres database, with test owner and app_role respectively.
LAUNCH_ROLE_MATRIX=1 node apps/backend-api/scripts/run-catalog-acceptance-matrix.mjs --matrix-only
```

Build the CMS and public app using the loopback API/portal/dashboard settings used by the catalog matrix; offline rendering can use the local test font in [reporter-to-reader rehearsal](reporter-reader-acceptance.md). When concurrent test execution produces interference, run backend serially (test-only DB required); record exactly which runner was used. The new role matrix is optional for the earlier #67 runner; it additionally asserts direct routes, menu contents and retired endpoint behavior.

Run the [reporter-to-reader journey](reporter-reader-acceptance.md) with two distinct disposable databases to cover human approval, private drafts, corrections and withdrawal. Use `news-gallery-reader-smoke.mjs` with its strictly named disposable gallery fixture for ordered approved galleries, arrow/keyboard/touch behavior, failed images, reflow and draft/live separation. Use public navigation regression (`navigation-browser-smoke.mjs` with the synthetic local API) for canonical URLs, search/filter Back, redirects and sitemap. The backend contact delivery integration test covers classified SMTP failure/retry, ambiguous acceptance, operator recovery and duplicate prevention without contacting a real relay. Excerpt-specific checks must keep full content only on detail, not paginated lists.

## Result record

Record the actual checkout/PR SHA(s), fixture version, layout, expected and actual results, evidence, defect/PR link, retest outcome, and release exception or pending gate. Do not claim actual staging integration when testing a local candidate with several unmerged branches. Any candidate conflict resolution belongs to the corresponding integration review; do not overwrite unrelated feature PRs. Retest the exact integrated staging SHA after all required dependencies land before completing #76 or #37.

No production metrics, deliverability, real provider operation, policy/operator signoff, manual assistive technology/zoom, deployment, or external consumer validation is established by these tests.

### Candidate run, 2027-01-01 (WIB)

Actual staging `6db4d593e2761b2af91b74781e65069c1f7bd4dc`; local candidates additionally integrated exact reviewed heads of PRs #143, #145, #146, #149, #153, #156, #157, #158, #161, #163 and #164. These are **local test merges only**. No remote merge or deployment. The current PR contains only QA source and documentation; #157 is its necessary account-approval base. The remaining independent prerequisites must land in staging and be retested before closure.

| Suite | Expected | Actual on local candidate |
| --- | --- | --- |
| Type check / build | All 5 workspaces, both frontend production builds | 5/5; CMS and Next builds passed |
| Database and backend | Fresh migrations, seed, preflight, API/privacy/outbox/recovery | 44 migrations; 105/105 serial backend tests |
| Unit tests | Dashboard and public tests pass | 84/84 dashboard, 16/16 public (React server conditions) |
| Catalog visibility / data preservation | ON/OFF/restore and failure recovery, two independent fixtures | 132/132 and 132/132; independent disposable databases removed |
| Approved gallery / private draft separation | Keyboard/touch controls, narrow layouts, invalid URLs, exact approval | 28/28 actual browser/API checks; 320/360/390px |
| Reporter-to-reader | Two actual human-review journeys, warm cache correction and withdrawal | 24/24 + 24/24, no runtime/unexpected dialog/protocol errors; both scratch databases dropped |
| Role matrix | Every role's direct API / UI and menu in desktop and narrow layouts, both catalog states | Candidate coverage passed across D and E: D completed full ON and non-admin OFF; focused E completed administrator ON/OFF at 1400/390px, 104 S76 checks. One combined full second rehearsal and actual integrated staging verification remain outstanding. |
| Public reader regression | Canonical, filtered Back/search, article/section, accessibility and redirects | 289/289 local browser/SSR/API regression checks with synthetic API; final completion recorded. |

All 629 passing integrated-candidate gallery, editorial-journey, catalog and reader regression checks are separate from the role diagnostics. Mail recovery and private preview are additionally covered by the serial backend integration tests. Production/manual gates and actual staging integration remain outstanding; do not use this PR or candidate result as launch approval. The three role-suite failures are test-harness verification blockers, documented in the verification evidence, not confirmed application authorization failures. Recheck the full matrix after actual staging integration.

#### Authorized fourth diagnostic, 02:12 WIB

517 role/API/menu PASS checks were recorded, covering the full ON matrix and OFF for anonymous, reporter, publisher, catalog editor and inactive staff, plus all nine OFF administrator API route checks and initial direct/menu checks. The run then stopped at the OFF administrator news categories route. Its live diagnostic screenshot and DOM show the actual permitted page, with the fixture newsroom category and edit action; the API read returned 200. The exact page heading is “News & Insight Categories”, rather than the incomplete test marker “News Categor”. This is an assertion mismatch, not an observed authorization denial. The later administrator OFF routes, full menu pass and second role rehearsal have not been claimed as passed. The disposable database was dropped.

The corrected exact heading and opt-in **admin-only** local diagnostic mode were prepared for the subsequent owner-authorized diagnostic. It checks the administrator in both catalog states at both widths and creates one disposable database; the default full runner remains unchanged and still checks all roles twice. To run the focused diagnostic after approval (with the same guarded local DB, builds and Chrome):

```sh
LAUNCH_ROLE_MATRIX=1 LAUNCH_ROLE_ADMIN_DIAGNOSTIC=1 node apps/backend-api/scripts/run-catalog-acceptance-matrix.mjs --matrix-only
```

The issue remains open. Do not use a partial diagnostic as a substitute for the release gate on actual integrated staging.


#### Focused administrator diagnostic E, 09:11 WIB

The cloud workspace was recycled before E. The pinned staging and all eleven PR heads were rechecked; a fresh clone, saved provenance and deterministic three-way/manual conflict reconstruction recovered **all 582/582 original source blob hashes**. The five QA files from `e52e2d74977a333b5d2d453ea89da3f2c2d0c141` were applied and matched their remote hashes exactly. This is the same local candidate (not a remote integration), with the previously prepared test-only corrections. No feature branch or live data was modified.

Reinstalled frozen dependencies with Node 24.24.0 and pnpm 9.9.0, rebuilt the shared schema, generated Prisma, and built both production frontends. Provisioned disposable PostgreSQL 17.12 and Chromium 143 locally; disabled the local PostgreSQL Unix socket because the cloud runner restricts it, using the loopback-only TCP connection. The first database startup did not reach the diagnostic. The subsequent **single** scoped E invocation completed with exit 0: **104 S76 role checks and 152 total PASS lines** (including repeated controls and retirement checks), full admin catalog ON/OFF at 1400/390px, corrected news category heading, all expected API and direct/menu outcomes, retired route noindex and 404s, no unexpected browser runtime exception. Fresh 44 migrations, seed, preflight and no-op migration passed. Disposable DB dropped and PostgreSQL stopped.

D and E together provide candidate role coverage; E repeats administrator ON and does not constitute a second all-role rehearsal. The earlier 629 independent browser/API checks and unit/integration results remain valid for the exact recovered candidate. Actual staging SHA still lacks prerequisite branches. Keep #76 and #37 open; retest the full role matrix and required integrated staging smoke runs after owner-controlled prerequisite integration. No hosted CI, remote merge, paid provider, live DB or deployment took place. Additional screenshots, redacted logs and reproducibility evidence are available to the owner in the E diagnostic archive.
