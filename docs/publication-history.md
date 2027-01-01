# Editorial publication history (S04-09)

The private CMS history records committed lifecycle transitions, not every draft edit
before initial publication. It is available to eligible staff with `news.view` and
is independent of the public news DTO and public caches. Events are ordered by
database timestamp and unique event ID (newest first). The cursor is scoped to the
story. IDs, actor IDs and version links are retained even when a staff account later
becomes unavailable. Names are current directory labels, not historic snapshots;
the immutable actor ID is the audit identity.

- Submission, return with private feedback, approval, correction draft save after
  publication, withdrawal and immediate release/republication each record the
  precise persisted revision involved. When withdrawing, the event points to the
  formerly live revision rather than the new working revision. The soft-delete
  path records withdrawal of any live version as well.
- Approval and the immediate release share the same exact decision timestamp,
  authenticated human editor and revision; they have distinct event IDs.
- Events and transitions commit in the same transaction, with a row lock and
  unique story/revision/action key. An invalid, stale or rejected transition
  cannot write an event. No update, delete or truncate of event rows is exposed;
  DB triggers reject row changes and truncation, in addition to restricted grants.
- Historical migration copies only stored review decisions, including their
  original actor ID and timestamp. It does not infer prior release/withdrawal or
  submission dates, change old actors or pretend a baseline import was human
  approval. Existing feedback is private. Unexpected editorial error logs omit
  input-containing error messages and stacks.
- The interface opens the exact private stored revision without changing unsaved
  editor state. The history and preview are loaded privately, no-store, and not
  included on public pages. Deleted story history remains persisted; the existing
  deleted-story staff route gate does not expose an editor or preview for it.

## AI and scheduled publication integration (follow-up #96/S14)

There is not yet a real AI generation/acceptance or scheduled release-worker
contract. Do not insert artificial AI history or assign the requesting user or
future worker as approver. This is a remaining cross-story acceptance criterion
of #52, to be verified when #96 provides genuine generation records. The event
model can be extended by that feature with separate generation/acceptance/
regeneration event kinds, generation run reference, actor kind and a dedicated
release actor. Generation runs before revision creation need their own stable
identity; only an accepted saved revision can be associated with review and
release. Persist these real associations in the same transaction as their
corresponding transitions; retain the original human decision ID through edits
rather than overriding it. Staff history may display authorized metadata, not
prompts or raw source excerpts, and public projection/logs must not expose them.
No provider is selected, called, or simulated as a real generation in this task.
