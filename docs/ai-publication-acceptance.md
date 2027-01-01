# AI publication isolation rehearsal (#102)

Extends the reporter-to-reader rehearsal in #23 with an isolated fake AI provider, real CMS/browser, public SSR and API on a scratch PostgreSQL cluster. Does not enable production AI, use provider credentials, publish a real article or run hosted CI.

## Reproduce

Use the same pinned Node 24 / pnpm 9 and local PostgreSQL role setup as [#23](reporter-reader-acceptance.md). Install the frozen lockfile, and set explicit loopback maintenance URLs for a **dedicated disposable** PostgreSQL instance. The non-superuser `app_role` must not bypass RLS. Local API/CMS/public/browser ports 8185/4185/4186/9286 must be free.

```sh
export JOURNEY102_ADMIN_URL='postgresql://<scratch-admin>@127.0.0.1:55497/postgres'
export JOURNEY102_APP_URL='postgresql://app_role@127.0.0.1:55497/postgres'
export CHROME_BIN=/path/to/chromium
export JOURNEY102_OUTPUT=/path/to/local-evidence
pnpm --filter backend-api test:ai-publication-journey --full
```

A local readable TTF may be supplied via `JOURNEY102_FIXTURE_FONT`; #23's offline mocked font fixture is reused. The runner constructs synthetic credentials/config, not inherited deployment env, builds, optionally runs all tests serially, migrates/seeds/preflights two newly created databases, rebuilds Next for each isolated rehearsal, runs the production app and browser, then drops each database in a finally step. Stop and remove the scratch cluster when done. The output contains synthetic fixture text only, test outcomes and screenshots; redact any unexpected local data before sharing.

## Gates

- Unique private generated/discarded/correction/source markers and a separate live companion marker; warm real public home/archive/category/related and sitemap. Verify direct slug and ID, search and metadata, private markers absent before approval. No provider network requests.
- Reporter's CMS generate/discard/regenerate/apply/submit; prohibit create-as-published, force-status update and legacy publish. Reject generate-only, reporter, service, disabled editor, impersonated actor, model flag, missing evidence acknowledgement, stale revision and mismatched article.
- Human returns unsupported content, reporter corrects and resubmits, exact current editor explicitly acknowledges evidence and confirms. Assert approved text/AI disclosure and same-version human audit+release timestamp. Real reader sees only corrected copy; original live companion never changes.
- Generate a new private correction to the live story; ensure old live DTO and rendered surfaces remain exact until new human approval. Simulate provider outage, return/edit/submit/review manually, preserve canonical URL and first publication date.
- The stale submitted revision and exact new approved version are reusable inputs for #77's future schedule/release-worker tests. Scheduling remains out of P0; no worker/schedule activation or fake release acceptance is introduced.
- Any private marker leak, unapproved disclosure/publication, nonhuman approval, stale decision transfer, missing audit record, unexpected browser error or cleanup failure must fail the rehearsal, not be waived.

Combine with actual integrated staging/regression checks in #76 and launch rehearsal #24 before production. This QA patch is stacked on #170 and incorporates #163/#161 prerequisite code only in its feature branch; it does not merge them into staging or claim final integrated release readiness.

## Verified candidate result

Both independent journeys passed **64 assertions each (128 total)**, plus awaited navigation and review states. All requested negative cases were intentionally denied. Five workspace type checks, 107 backend tests and 85 CMS tests passed without skips; Vite, two Next production builds and fresh 43-migration seed/preflight checks passed. Three isolated databases (backend suite and two journeys) were removed and PostgreSQL stopped. Existing pg concurrent-query deprecation and Vite bundle warnings are documented; no runtime exceptions or unexpected browser dialogs. Evidence is synthetic, with a separate approved-reader screenshot from each database. No real provider call or hosted CI action. This validates the tested #170 + #163 candidate, not yet the full actual staging branch. Link this evidence to #24 and repeat after owner integration before approving release.
