# Public news cache refresh and recovery

This runbook is for NMDC release operators. It covers the application cache,
not live CDN traffic, and does not authorize a deployment. See [PRD F6 and
freshness target](prd.md), [sitemap capacity and diagnostics](sitemap.md), and
[backend revalidation helper](../apps/backend-api/src/lib/public-site-revalidation.ts).

## Configuration and release check

Set the same server-only, randomly generated secret of **at least 32
characters** in the backend and public-site deployment environments. Keep it
out of source code, browser bundles, logs and screenshots. The backend
`PUBLIC_SITE_URL` must be the intended site's HTTPS origin in production;
the local rehearsal uses loopback. The Next handler independently rejects an
absent, too-short, or mismatched secret; the backend rejects a configured
value shorter than 32 at startup. Leaving it unset is allowed for development,
but is a release blocker. An authenticated no-op check returns only a coarse
status (not the token or a hash of it):

```sh
pnpm --filter backend-api cache:check
# Successful JSON: {"operation":"check","outcome":"revalidated"}
```

Run in the server environment with the deployed backend configuration (never
paste the secret into the command line). A nonzero exit, `not_configured`,
`failed`, or a missing acknowledgement blocks launch. This proves the
configured endpoint accepted the secret, **not** that all readers are fresh.

## Invalidation map

| Committed change | Invalidation | Consumer |
| --- | --- | --- |
| Approve exact reviewed revision (first publication, correction, republication) | `news` | Homepage headline/latest, news list/search, section lists, detail by slug/ID and metadata, related articles and sitemap |
| Explicit withdrawal, deletion of a live story | `news` | Same surfaces; origin returns 404 immediately, homepage lead/fallback and sitemap remove the withdrawn story |
| Select/clear homepage lead; active section update | `news` | Homepage lead, navigation/categories, section and article feeds, sitemap |
| Product/category write | `products` | Public catalog data and homepage product cards/sitemap when enabled; no news-tag eviction |
| Catalog setting #62 | `products` after update; fresh, no-store visibility check | Homepage/navigation, product routing and sitemap. This settings API is in separate [PR #149](https://github.com/alyeaaah/nmd-monorepo/pull/149), not yet integrated when this runbook was written. The settings compatibility check passed on the exact PR #149 candidate with this cache helper overlaid (product-only purge, rejection and retry, fresh public state; 87 browser checks with local fixture fonts). Actual staging integration and production configuration must still be checked before release. |

Draft edits, submit/return, private preview, denied/conflicting/failed DB
writes do not invalidate public news. The backend waits until a transaction
commits before attempting refresh. Withdrawal reports the cache outcome
separately; other committed writes schedule refresh after the response. Do not
treat an acknowledgement as an observed page change. The one-hour fallback
is **not** the launch freshness target or a hard delivery SLA; stale entries can
persist during upstream outages.

## Alert and recover

Route the structured backend event `public_cache_refresh` with
`outcome=failed|not_configured` to the release operator. It reports operation,
tag, coarse reason and HTTP status (when available), never response content,
URL, raw error or secret. The network call is bounded to five seconds and
does not follow redirects. A failed refresh does not undo a committed
publication: do **not** repeat approval/withdrawal or rewrite its revision.

1. Confirm origin reflects the committed revision or expected 404. Compare the
   canonical slug and legacy ID, list/section/related/homepage and sitemap.
2. Check the target origin, matching secrets, connectivity, timeout and
   authorization. Restore configuration as needed; rerun `cache:check`.
3. Reissue only the affected cache tag (idempotent purge, no editorial writes):

   ```sh
   pnpm --filter backend-api cache:refresh news
   # or products for catalog-only changes
   ```

4. From a fresh anonymous HTTP request, verify the expected version across
   affected paths. A missing/incorrect version after a successful purge is a
   separate incident. Escalate to the release owner, keep stale-content
   incident open, and do not report success or change the database.
5. Record outcome, coarse failure and elapsed time; never record reader
   queries, request bodies, credentials, or article drafts in metric/log
   exports. If there are zero observed committed publications, mark freshness
   unavailable (not 100%). The proposed PRD target remains 95% within 60
   seconds from approval to anonymous visibility; local synthetic timings
   do not prove production SLO compliance.

## Rehearsal

Use only a new disposable PostgreSQL database, fixture accounts, and local
backend/Next server. Build the public site against the loopback fixture and
run [editorial-cache-smoke.mjs](../apps/public-site/scripts/editorial-cache-smoke.mjs).
It measures eight anonymously requested paths (including related article and
sitemap), lead, edits and failed-withdrawal recovery. The [CMS browser
regression](../apps/internal-dashboard/scripts/news-private-preview-smoke.mjs)
checks actual editorial controls and private preview isolation. The focused
backend test exercises missing/short configuration, rejection, incorrect
acknowledgement, redirect, timeout and explicit recovery. The existing CMS regression passed 41 assertions including actual draft/preview isolation and private correction return; its later editor navigation after saving timed out in the local harness. Full legacy regression is not claimed. Settings candidate compatibility was verified separately, not deployed or merged. Actual staging integration and production deployment/CDN measurements remain separate release checks.


### Synthetic observation (local single-instance rehearsal)

The focused rehearsal observed the following elapsed times from submission
of the publication or lead command to confirmed anonymous visibility across
the stated routes. The recovery rows start **after** restoring configuration,
and include the two operator CLI invocations; they are not approval-to-visible
samples:

| Scenario | Observed elapsed | Routes |
| --- | ---: | ---: |
| First approval | 1,078 ms | 8 |
| Lead selection | 64 ms | 1 |
| Approved edit | 440 ms | 8 |
| Republication following missing configuration | 150 ms | 8 |
| Republication following rejected refresh | 215 ms | 8 |
| Restore missing configuration and retry | 1,742 ms | 8 |
| Restore rejected refresh and retry | 1,412 ms | 8 |
| Restore timed-out refresh and retry | 1,740 ms | 8 |

The timeout returned a separate failed refresh in the five-second bound.
All three withdrawals committed at the origin and the explicit purge recovered
all eight public paths without duplicating a withdrawal event. These are
synthetic observations from a disposable database: there is no production
traffic, configured monitoring destination, CDN or distributed-instance
freshness evidence. Do not present the observed test fraction as the
proposed launch SLO.
