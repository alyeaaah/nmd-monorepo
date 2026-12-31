# Contact delivery and recovery (#71)

The public contact API responds **201 after the submission and one outbox row commit together**. It does not promise email arrival. Existing submissions are not automatically backfilled or emailed. The delivery row references the original submission instead of copying its personal information.

## Configure per environment

- Set `CONTACT_NEWSROOM_EMAIL` to one approved private editorial inbox. No defaults. Use an isolated, approved test inbox in preview; never configure a production inbox for tests.
- Use the existing SMTP variables. Set a unique random `CRON_SECRET` at least 32 characters long, stored server-side only.
- Leave `CONTACT_DELIVERY_ENABLED=false` until the inbox, credentials, scheduler and environment are confirmed. Missing configuration retains feedback and returns 503 from the worker without sending or incrementing attempts.
- A previously bound recipient is never silently redirected when configuration changes. Such rows enter BLOCKED; an administrator must explicitly reconcile them after verifying the new inbox is authorized.

## Invocation (serverless)

The existing Vercel Express function supports `GET /api/v1/internal/contact-delivery/run` with `Authorization: Bearer <CRON_SECRET>` (also accepts POST for an approved operator or scheduler invocation). Each request claims at most one due delivery; simultaneous workers skip claimed rows. It returns only status and counts, with no personal data. Authentication is separate from user sessions; never put the secret in a URL.

After the owner approves deployment, choose an existing trusted scheduler that can make authenticated GET requests or Vercel Cron, **verify the plan permits the cadence and estimated load**. Vercel Cron uses GET and the configured CRON_SECRET bearer header; see [Vercel Cron management](https://vercel.com/docs/cron-jobs/manage-cron-jobs). A sample, not enabled in this PR:

```json
{"crons":[{"path":"/api/v1/internal/contact-delivery/run","schedule":"*/1 * * * *"}]}
```

Until configured and deployed, the queue can be processed only by a protected manual invocation. Adjust cadence and concurrency to observed load; a function uses an 18-second SMTP deadline and has a 120-second claim lease. Do not use untracked timers or background tasks as the recovery mechanism. No cron, paid service or live SMTP is activated by this change.

## Retry and duplicate-send boundary

- Initial attempt, then only after a **definite pre-acceptance failure or explicit SMTP 4xx rejection**: retry after one minute, then five minutes. Three automatic attempts per initial sequence; permanent 5xx or exhausted retries produce FAILED.
- Stable Message-ID helps match provider records; it is **not** an idempotency guarantee. SMTP can accept a message but timeout before acknowledging; ambiguous errors, process crashes or expired claims become NEEDS_REVIEW. Never automatically retry such rows. A recorded SMTP acceptance means the transport accepted the message, not evidence the destination inbox received it.
- Claims are atomic, each attempt is persisted before calling SMTP, and successful state transitions match the exact claim token. A worker returning after lease recovery cannot overwrite the newer state.
- The operator status endpoint returns only delivery metadata, stable Message-ID, attempt history and audited resolutions. It excludes message content, submitter and recipient addresses. Never include raw SMTP errors or PII in logs.

## Operator recovery

Use an interactive enabled Admin/Superadmin session. List actionable delivery metadata via `GET /api/v1/admin/contact-delivery?status=NEEDS_REVIEW&page=1` (also filter PENDING, FAILED or BLOCKED). Inspect `GET /api/v1/admin/contact-delivery/:submissionId` and compare the stable Message-ID against the approved inbox/provider logs. Do not assume that absence from an inbox proves non-acceptance. If unknown, leave NEEDS_REVIEW and investigate; do not send another copy.

After reliable confirmation of acceptance, reconcile a NEEDS_REVIEW record with `CONFIRMED_ACCEPTED`; it becomes SENT with the operator as reviewer. After reliable confirmation that the provider did not accept the message, correct configuration if necessary and reconcile FAILED, BLOCKED or NEEDS_REVIEW with `CONFIRMED_NOT_ACCEPTED`. The endpoint requires the observed status and attempt count, records actor/time/outcome, and reopens only a bounded retry allowance (maximum six cumulative attempts). Never reuse the original reader form to recover a delivery. If the cap is reached, stop and handle manually, explicitly tracking any separately authorized action.

Synthetic tests use a local disposable database and mocked transport; no email is sent outside the test process. Do not run the suite against any connected or production database.
