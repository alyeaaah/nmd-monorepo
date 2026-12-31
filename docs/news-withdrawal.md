# Explicit withdrawal and republication (S04-11)

Saving a working draft is not a publication action. PUT/PATCH news requests
that include a legacy `publicationStatus` field are rejected (403) without
changing the article or its public cache. Clients should omit that field on a
draft save. Creating a draft is unchanged; direct publishing is still
rejected.

Withdrawal is `POST /api/v1/admin/news/:id/withdraw` with the story ID,
`expectedRevisionVersion` (latest saved working version) and
`expectedLiveRevisionVersion` (exact public revision). The UI requires a
separate confirmation, names the live story/version, and defaults the dialog
focus to cancellation. Unsaved edits must be saved or deliberately discarded
first; a cancellation does not send a request.

Only an eligible interactive staff session with both `news.update` and
`news.publish` may withdraw. The transaction locks the story, checks both
versions and current visibility, rechecks the current staff grants/token
under the auth epoch lock, and rejects stale requests with 409. On success
it copies the latest saved working content into a new private DRAFT version
(including a proposed correction marker/note if applicable), retains all old
revisions/feedback, logs a single WITHDRAWN event for the actual previously
live version and clears the public pointer. A new draft version means stale
queued approvals cannot republish the article. A selected homepage lead is
cleared within the same transaction, but a competing story's lead selection
is not cleared. Soft deletion also clears any matching live lead.

The existing public visibility predicates exclude the withdrawn story.
After the transaction commits, the public news tag purge is attempted and
the response reports `publicCacheRefresh` separately from the committed
withdrawal (`revalidated`, `failed`, or `not_configured`). A failed/cache
unconfigured purge does not roll back the withdrawal or authorize repeating
it; the CMS warns the publisher. Rejected or cancelled withdrawal never
revalidates. The existing revalidate route can be retried by an authorized
operator; durable retry/alerting and mandatory production cache credentials
remain launch-readiness work (#24). Healthy server-cache invalidation is
verified; an already-open tab may retain old Router Cache/DOM until it
refreshes, and failed purges can leave cached pages until repaired or TTL.
Do not claim instantaneous removal in every browser. Republishing requires
submission and an eligible human's exact-version approval through the
editorial review workflow. That produces a REPUBLISHED event with the
original story ID, slug and first publication date, and its new release
time. Previously released material correction notices are preserved. The
old explicit homepage lead selection is deliberately not restored; a story
may still be shown by ordinary newest-live fallback or manually selected
as a new lead.
