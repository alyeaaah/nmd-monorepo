# Launch measurement: publication and newsroom feedback (#72)

## Publication attempt definition

One server-generated opaque UUID per requested publication operation. The durable row records only operation, timestamps, terminal outcome, HTTP status and (for an actual approved publication) cache-refresh result. No article IDs, account names/IDs, request URL, raw text/query, IP, email, credentials, tokens, or exception details.

Included: POST /api/v1/admin/news/:id/approve (new and repeat release), blocked direct POST /api/v1/admin/news/:id/publish, and legacy POST /api/v1/admin/news or PUT/PATCH /api/v1/admin/news/:id **when the parsed body explicitly asks for publicationStatus: "PUBLISHED"**. Ordinary draft saves, submit/return, withdrawal and lead changes are not publication attempts. Malformed JSON on an explicit route is recorded before parsing; on a generic draft route the publication intent cannot be inferred from an unparseable body.

Classify each terminal response exactly once: 2xx = SUCCESS; 401/403/429 = DENIED; 409/412 = CONFLICT; remaining 4xx (including missing/invalid target, malformed JSON) = VALIDATION; 5xx, unexpected status or no completed response = SERVICE. A connection interrupted before a complete response is a SERVICE outcome with null HTTP status. Starting an attempt creates a row before the request; an interrupted process or failed metric write can leave an unfinished row. Count unfinished separately and investigate safe metric-write-failure logs, never silently count them as successes. Request retries are new attempts even when they concern the same article.

Publication success measures the committed approval HTTP response, not immediate freshness. The existing async public cache refresh remains separate: REVALIDATED / FAILED / NOT_CONFIGURED / unobserved. A cache failure must not undo or reclassify a successful publication. No external monitoring provider is required. Database outage can prevent metric persistence; the write path does not falsely claim success or block solely because instrumentation fails. Use the existing editorial publication history independently for release reconciliation.

## Feedback delivery

The durable #71 submission, outbox, attempt and resolution tables are the metrics source of truth. Do **not** write duplicate counters or log message bodies. Accepted submissions = stored contact rows in the cohort. Count unique outbox rows separately; missing outbox identifies old or anomalous submissions. Count SMTP acceptance as SENT, including explicit confirmed acceptance. This is not a guarantee of destination inbox arrival. Unresolved deliveries are PENDING, SENDING, FAILED, NEEDS_REVIEW or BLOCKED; never mix attempt counts with distinct submissions. Attempts count separately by attempt start, with outcome (claimed, accepted, retryable, failed, ambiguous) as currently observed.

## Reproducible report

Use the same explicit UTC half-open period [from,to) for both cohorts. Publication terminal attempts are grouped by completed time, unfinished by started time. Feedback submissions and their current delivery state are grouped by submission creation time; attempts by attempt start. The delivery states are a **current snapshot of that cohort**, not a historical as-of reconstruction. Re-running later may show a retry succeeding. Publication success rate = SUCCESS / all terminal attempts; SMTP acceptance rate = SENT / accepted submissions; a zero denominator returns **null / not enough data**, never 0% or 100%.

The read-only query is implemented in [launch-metrics.ts](../apps/backend-api/src/modules/v1/metrics/launch-metrics.ts). Run only against an explicitly authorized environment:

```bash
pnpm --filter backend-api metrics:launch 2027-01-01T00:00:00Z 2027-01-02T00:00:00Z
```

This emits only aggregate JSON from one database snapshot (no PII, no provider calls or writes). For SQL reconciliation, the same source includes the full parameterized CTEs: publication outcomes and unfinished rows; contact cohort left-joined to unique outbox; attempt outcomes. Compare terminal count with the sum of its five outcomes, accepted feedback with outbox + missing, unresolved with the sum of non-SENT states, and attempt total with its outcome buckets. Keep production retention and monitoring cadence for launch review; this PR does not deploy or schedule reports.
