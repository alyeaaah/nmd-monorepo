# NMDC Feed: launch measurements and operating thresholds (#74)

**Status: proposed launch operating plan, not a deployment or activation.**
The [PRD](prd.md#launch-checks-and-measurement) defines the business questions;
the [publication checklist](branding.md#before-a-public-launch) still requires
review of the real operator, origin, policies, sender and newsroom inbox.
Use NMDC Feed for the portal and NMDC CMS for the editorial application.

## Source and scope

This plan links the three reviewed prerequisite changes. They were verified
on synthetic local data, but are pending owner integration at the time of this
review. Do not infer production capability from an open PR.

- [Publication and feedback contract (#72, PR #159)](https://github.com/alyeaaah/nmd-monorepo/blob/f190d08e287456034d826bd568017eb1e528b6e3/docs/launch-measurement.md),
  [aggregate query](https://github.com/alyeaaah/nmd-monorepo/blob/f190d08e287456034d826bd568017eb1e528b6e3/apps/backend-api/src/modules/v1/metrics/launch-metrics.ts)
  and [synthetic API test](https://github.com/alyeaaah/nmd-monorepo/blob/f190d08e287456034d826bd568017eb1e528b6e3/apps/backend-api/tests/launch-metrics.integration.test.ts).
  [Contact delivery recovery (#71)](https://github.com/alyeaaah/nmd-monorepo/blob/f190d08e287456034d826bd568017eb1e528b6e3/docs/contact-delivery.md)
  remains the operational source for SMTP state and ambiguity.
- [Privacy-safe discovery contract (#73, PR #160)](https://github.com/alyeaaah/nmd-monorepo/blob/15a274be61695541363240a714d6eafd58979f36/docs/discovery-measurement.md),
  [typed event schema](https://github.com/alyeaaah/nmd-monorepo/blob/15a274be61695541363240a714d6eafd58979f36/packages/shared-schema/src/v1/discovery-metrics.ts).
  The ordinary production build remains **inert**: no tracker network
  destination or consent system has been approved.
- [Cache readiness and operator recovery (#22, PR #161)](public-cache-recovery.md),
  [backend helper](../apps/backend-api/src/lib/public-site-revalidation.ts),
  and [synthetic freshness rehearsal](../apps/public-site/scripts/editorial-cache-smoke.mjs).
  A successful revalidation acknowledgement is not evidence of a fresh reader
  response. The one-hour fallback is not an SLA.

## Metric dictionary

Use explicit UTC half-open windows `[from,to)`. Report count, denominator,
rate or latency, coverage and measurement environment together. Rates are
`null`/unavailable at denominator zero, not 0% or 100%. Never mix synthetic,
staff or test observations into production reports. Backend reports are
request/outbox aggregates, not user-level analytics.

| Metric | Data source and numerator | Denominator, exclusions and interpretation |
| --- | --- | --- |
| Publication success | #72 `publication_attempts`: terminal SUCCESS | All terminal attempts completed in the window; validation, denied (including throttled), conflict and service separately. Includes requested approval and blocked direct/legacy publish intent; not draft, submit, return, withdrawal or lead. Incomplete rows started in window reported separately. An intentional HTTP retry is a new attempt, not another published article; a cache recovery is not a publication attempt. |
| Publication failure breakdown | Counts VALIDATION, DENIED, CONFLICT, SERVICE in same cohort | Each rate divided by terminal attempts; don't drop intentional errors or failed legacy attempts. A missing metric due to DB/instrumentation failure is a coverage incident, not success. |
| Cache refresh acknowledgement | #72 successful APPROVE attempts: REVALIDATED, FAILED, NOT_CONFIGURED, unobserved | All successful approval attempts, with unobserved included in the denominator. Not anonymous visibility, not a count of different articles. Recovery/retry purges never change immutable publication outcome. |
| Approval/withdrawal-to-visible delay | Proposed anonymous probe of the exact committed live revision/correction, or expected 404 after withdrawal. Start at recorded transaction commit, end at first confirmed matching response on **all required** reader paths. #22 has local request-start-to-visible rehearsal, not this production telemetry. | One observation per committed first/republication, approved edit or withdrawal in cohort, not per page or per retry. Include failure/late observations; a completed deadline without confirmed freshness is a miss. Unknown or absent probe/commit coverage is separately unavailable; do not report an SLO pass from only successful observations. Lead/settings changes can be tracked separately, not added to publication numerator. |
| Empty search rate | #73 `search_empty` | All eligible successfully committed `search_completed`, including empty. Exclude outages, failed fetch, typing, rerender, category-only edits, pagination, back/reload and test/staff/preview/nonconsent/opt-out traffic. No raw terms. |
| Search-to-open rate | #73 `article_open` with source search | Completed eligible searches, including empty. At most one qualified same-tab live article arrival per search, no repeated result open/reload/direct URL or abandoned navigation. Do not infer cross-device/tab conversion. For production, establish coherent search cohort/window attribution without persistent identifiers before reporting this rate; adjacent arbitrary event bins are not a reliable conversion cohort. |
| Section / homepage lead referral | #73 `article_open` with respective source enum | Source counts; optionally divide each by total attributed opens (not by page views or impressions). Section/lead exposure denominator is not implemented, so no CTR. Exclude previews, direct navigation, new tabs, failed arrival and noneligible traffic. |
| SMTP acceptance | #71/#72 distinct accepted contact submissions with outbox status SENT | All distinct accepted submissions created in cohort (incl missing outbox); SMTP acceptance ≠ delivered to inbox. Unresolved, missing and successful rows are separate. Re-query shows current state of cohort, not historical as-of state. |
| Delivery failures / backlog | Distinct current FAILED; also PENDING, SENDING, NEEDS_REVIEW, BLOCKED and missing outbox counts | FAILED / accepted submissions for terminal failure rate. Unresolved = pending + sending + failed + needs_review + blocked; missing outbox separately, so not-sent can include both. No inferred inbox delivery. |
| Transport attempts | #71 `contact_delivery_attempts` started in window; CLAIMED, ACCEPTED, RETRYABLE, FAILED, AMBIGUOUS | Attempt volume and outcome mix are operational diagnostics, not unique submission counts; a retry on one submission is one additional attempt only. An uncertain SMTP acknowledgement must not be resent automatically. |

The two backend time windows are intentionally different: publication terminal
rows by completed time (unfinished by started time), feedback by submission
creation time, and transport attempts by attempt start. Use one database
snapshot per report. Do not reconstruct per-reader activity or attempt to join
publication/discovery events to account/article identifiers.

## Proposed operating thresholds (owner approval required)

The only PRD numerical launch target is **95% of committed editorial changes
visible within 60 seconds**. Treat it as a proposed SLO, not an observed
result. Before launch, define probe coverage, sample windows and minimum
sample size, ownership, rollback/recovery route, and monitored origins.
Report the observed numerator/denominator and missing coverage; don't call a
small fixture sample or a zero denominator a production pass.

| Signal | Proposed operational response | Accountable roles (assign named owners before launch) |
| --- | --- | --- |
| Any stale withdrawal, missed public correction, failed/not-configured cache refresh, or verified visibility delay over 60s | Investigate promptly; open freshness incident, verify origin and recover affected tag. Repeated misses or unavailable visibility probes block SLO claims. | Release operator + editor on duty |
| Publication SERVICE or persistent unfinished/unobserved instrumentation | Review safe error status, DB/cache readiness and editorial history; do not republish to improve the metric. Compare counts and coverage at each release. | Backend/release operator |
| Validation, denied, conflict | Review daily or after spike; verify workflow, permissions and stale revision conflict. Never loosen authorization to raise conversion. Numerical alert baseline is not yet calibrated. | Editorial lead + release operator |
| Missing outbox; FAILED, NEEDS_REVIEW, BLOCKED; overdue queue | Triage at next staffed interval, prioritizing missed correction. Ambiguous/expired lease requires reconciliation, not blind resend. Confirm configured inbox and scheduler before launch. | Newsroom owner + operations administrator |
| Empty-search or result-open shifts | Review weekly once approved telemetry and adequate samples exist. No automatic numerical thresholds yet. Use only privacy-safe aggregates, not raw query logging. | Product/editorial lead |
| No data / telemetry disabled / report unavailable | Mark unavailable, check environment and instrumentation health, distinguish no eligible activity from missing coverage; never backfill a rate using guessed values. | Report owner + service operator |

These are draft human review rules, not configured alerts, timed automation,
budgeted analytics, or implied staffing commitments. No provider activation
is part of this PR.

## Reproduce the synthetic observations

Use [the fixture](fixtures/launch-measurement.json) captured from actual
synthetic verification and its zero-window report. Run from repository root
with Node 24:

```sh
node docs/fixtures/launch-measurement-check.mjs
```

The [fixture checker](fixtures/launch-measurement-check.mjs) checks the actual aggregate invariants, null denominators, one eligible
open per nonempty search in the closed fixture session, strict allowlisted
discovery payloads, and a separation of recovery timings from normal
publication samples. It uses no database, network, secrets, or identity data.

| Synthetic metric | Calculation / observed value |
| --- | --- |
| Publication success | 3 / 14 = **21.43%**; 2 validation, 6 denied, 2 conflict, 1 service, plus 1 unfinished outside denominator. Intentional negative tests are included; this is not a real editorial reliability baseline. |
| Cache acknowledgement | 1 revalidated, 1 failed, 1 not configured; 0 unobserved among 3 successful approvals. |
| Feedback | 5 accepted, 4 outbox, 1 missing (historical fixture). 1 SENT / 5 = **20%** SMTP acceptance; 1 pending, 1 failed, 1 needs-review = 3 unresolved, excluding the separate missing outbox. Terminal failed / accepted = 1/5 = 20%. |
| Transport | 4 attempts: 1 retryable, 1 accepted, 1 failed, 1 ambiguous. The retried submission remains a single accepted submission. |
| Discovery | 2 completed searches, 1 empty (**50%**), 1 search result open (**50%** of all completed searches), 1 section open, 1 homepage-lead open. Attributed open total 3; each source 1/3. No production analytics enabled. |
| Cache rehearsal | Normal request-start-to-visible samples 1,078 / 440 / 150 / 215 ms (all 4 within 60 s across eight reader paths); separately lead 64 ms. Three failure recoveries after restoration 1,742 / 1,412 / 1,740 ms; these are not full withdrawal-to-visible timings. Full production SLO **unavailable**. |
| Empty inputs | All ratio outputs null; no observation of production success. |

The backend fixture originates from the focused actual API/worker test on PR
#159 with #22's min-32 helper overlaid on a disposable database; the empty
report comes from the read-only CLI. The discovery sequence is the actual
test-enabled synthetic browser log from PR #160 (ordinary build emits zero).
The timings are PR #161's warmed actual Next/DB fixture observations from
request start, not exact recorded commit timestamps; a failed-recovery sample
does not become an SLO success simply because its post-restore purge is fast.

For a new synthetic run after staging integration, prepare an isolated
loopback PostgreSQL database (migrate, seed, preflight) and mock SMTP. Run
the #72 linked integration test using the project's existing test fixture
setup, then read `SYNTHETIC_LAUNCH_METRICS` from its aggregate-only output.
For an authorized DB report use:

```sh
pnpm --filter backend-api metrics:launch 2027-01-01T00:00:00Z 2027-01-02T00:00:00Z
```

Replace the period with the intended UTC cohort, never credentials or text.
For data-free verification use a known empty UTC window in the disposable
database. For #73, follow its linked browser instructions, local test flag
and explicit synthetic consent; keep production adapter off. For #22, follow
the cache runbook and reproduce warmed publish/edit/withdraw plus failure
recovery. The wider CMS regression was partial after an editor navigation
timeout; do not represent it as fully passing.

## Runbook: stale article or missed correction

1. Editor on duty verifies the exact approved revision/correction or
   committed withdrawal in NMDC CMS and its immutable history. Confirm no
   private draft or unapproved AI-generated revision has been exposed. For
   reader feedback, check the authorized newsroom queue and approved inbox;
   don't paste the reader's contact details, message or raw query into logs.
2. Release operator compares a fresh anonymous response with the public API
   origin. Inspect canonical slug, old numeric ID, home/lead, list/search,
   section, related stories, metadata and sitemap. Withdrawal should return
   404 at both routes and disappear from discovery. If origin is wrong,
   investigate the publishing transaction/authorization before purging.
3. If origin is correct but reader view is stale, follow the [cache recovery
   runbook](public-cache-recovery.md): verify intended HTTPS origin and
   matching server-only secret using `cache:check`, then retry
   `cache:refresh news`. Never repeat approve, withdraw, or change data to
   repair a cache. Recheck the same warmed reader paths anonymously; an
   acknowledgement alone is not verification. Escalate unresolved or late
   stale content to the assigned release owner and record start/end,
   coarse state, missing coverage and approved remediation, not raw content.
4. If correction feedback was accepted but not seen, follow the [contact
   delivery recovery runbook](https://github.com/alyeaaah/nmd-monorepo/blob/f190d08e287456034d826bd568017eb1e528b6e3/docs/contact-delivery.md).
   Verify accepted submission, outbox, and authorized provider/inbox
   evidence; SMTP acceptance is not inbox arrival. Do not repeat the public
   form. Reconcile ambiguous acceptance with the approved operator flow,
   leave uncertain cases NEEDS_REVIEW, respect bounded retries and never
   automatically resend uncertain mail.
5. Confirm the verified current state to the newsroom/release owner and
   record the incident duration, outcome and whether the freshness measure
   had full coverage. Correct only after human editorial review. Do not
   publish an AI draft or change live data as an operational shortcut.

## Open release decisions

- Assign actual review/on-call roles and approved cadence; configure
  authorized alert destination and escalation, staffing and incident owner.
- Approve plan/budget and actual metrics retention, access control, safe
  thresholds and minimum sample size. Confirm telemetry, probe coverage
  across deployment instances/CDN, commit-to-visible time and retry
  reconciliation. Do not activate provider, scheduler, tracking, probes or
  monitoring without deployment approval.
- Confirm privacy/cookie notice, consent handling, age/region or other
  applicable restrictions, bot/test/staff exclusion, data retention and
  external analytics destination under #73. Keep raw query, full URLs,
  article/account IDs, IPs, persistent identifiers and message text out of
  reports. An authorized private operational lookup is not a general metric.
- Confirm newsroom inbox and scheduler under #71; verify actual receiving
  workflow and conditions for manual reconciliation. Do not infer successful
  receipt from transport acceptance.
- Owner integrates #71/#72/#73/#22 into staging, then verify the combined
  story #36 acceptance and current production release gates. Do not close
  the parent merely because a docs PR exists.
