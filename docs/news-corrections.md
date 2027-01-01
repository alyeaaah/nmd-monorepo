# Dated material corrections (S04-10)

A proposed revision of a previously published story may mark a material
correction and include a reader-facing plain-text note (maximum 2,000
characters). A reporter may save an incomplete private draft. Submission and
approval of a material correction require a nonblank public note. A revision
without the marker must not carry a correction note. The note is independent
of the private reviewer return explanation.

The marker and note belong to the revision, including its saved private
preview and editorial comparison. The first publication cannot be a
correction. Editing or resubmitting a private proposal preserves its
marker/note unless the author deliberately changes them. A new proposal
following an approval starts unmarked; prior released notes are not copied
as new corrections.

The existing story row lock and exact-version human approval transaction
publish the new body/title/summary/metadata/note together through the live
revision pointer. The original slug and first publication date remain
unchanged. The release decision time becomes the public revision's
`updatedAt`, not the time the draft was saved. The news cache tag is
revalidated after approval, not draft saving, submitting, returning or private
previewing.

Public article detail reads the approved live snapshot and dated correction
notices at a single database snapshot. A notice is eligible only if its
material revision has an actual release/republication event and is no newer
than the current live revision. Subsequent nonmaterial updates do not erase
earlier public correction notices. The public notice DTO contains note and
publication timestamp only: no staff actor identifiers, private feedback,
draft material or merely approved future scheduled releases. Public list and
metadata continue to project approved content and the stable canonical URL,
with the approved modification date. Reader-visible correction notices are
not hidden behind scroll-reveal animations. Existing historical stories have no
inferred material flag or correction note; the additive migration leaves
their content and live pointer unchanged.
