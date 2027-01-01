# Scheduled publication (S10-02 / #77)

A publisher uses the interactive authenticated
`POST /api/v1/admin/news/:id/schedule` with `newsId`, the submitted `version`,
`schedule: { scheduledFor, sourceTimeZone }`, and (for AI-assisted stories)
the existing explicit `aiEvidenceReviewed: true` acknowledgement. The target
must be a future UTC ISO timestamp; the timezone is an IANA display reference.
Existing immediate `/approve` semantics and immediate-publication metrics
are unchanged. Scheduling records the exact immutable human decision and an
approved private revision, without changing the live pointer or publication date.

`GET /api/v1/admin/news/:id/schedule` returns the latest private schedule
for staff with news viewing permission. `POST .../schedule/cancel` requires
a publisher's current interactive session and exact `newsId`, `version`,
`scheduleId`. A cancelled approval is retained in the audit history; edit
and submit a new revision to schedule again.

Run the worker from the **compiled restricted backend runtime**, not with the
migration owner or via a public endpoint:

```sh
node dist/cli/run-due-news-releases.js
```

This is a bounded one-shot command (20 jobs). It takes the story lock before
the schedule lock, checks the database clock and current human approval,
account eligibility, token epoch, exact working revision, release eligibility,
AI evidence and media, and writes the pointer, event and completed state
atomically. The scheduler is a distinct actor kind, never a human signer.
No early publication, no effect on first-published date of a correction or
republication; late releases report elapsed milliseconds after the due instant.

Edits (including accepted AI regeneration using the shared edit transaction),
withdrawal and deletion cancel pending schedules. Cancel/run races serialize on
the same story. A missing/revoked/mismatched approval or ineligible revision
fails closed. Transient errors increment a bounded retry record after rollback.
Terminal jobs are not retried. Cache refresh is attempted once after committed
releases; if the process dies after commit or refresh fails, use the existing
cache recovery command, not a replay of publication.

Keep timer/cron installation, real staging rollout and provider configuration
separate and explicitly approved. No scheduler is enabled by this change.
Use an isolated PostgreSQL database with current migrations, seed and distinct
runtime role to run the tests (RBAC_TEST_DATABASE=1); never point test fixtures
at a hosted/live database. New migrations enable RLS, restrict lifecycle-only
runtime updates and deny direct Data API roles.
