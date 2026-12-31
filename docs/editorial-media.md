# Editorial image uploads

The CMS uses the same signed direct-upload flow for product and editorial images, but authorizes each kind separately. Existing stored URLs remain valid.

| Upload kind | Required permission(s), at both signing and finalization |
| --- | --- |
| `news-image` | `news.view` and `news.upload` |
| `product-image` | `products.view` and `products.update` |
| `dosage-form-icon` | `products.view` and either `products.create` or `products.update` |

Assign News & Insight → Upload images to a newsroom role with View. This does not confer any permission to publish articles, edit products or create other content. The publishing editor and administrator roles receive the grant; other roles can receive it explicitly through role management.

1. `POST /api/v1/admin/media/direct-uploads` with
   `{"kind":"news-image","fileName":"cover.png","byteSize":2048}`.
2. Send the file and returned signed fields to the returned upload URL.
3. `POST /api/v1/admin/media/direct-uploads/finalize` with
   `{"kind":"news-image","publicId":"<signed public ID>","uploadToken":"<signed token>"}`.
   Use the returned verified asset URL only after this succeeds.

The token is bound to the authenticated signing actor, upload kind, public ID and expiry. Do not persist the token in an article, and restart the upload if an older token predates the actor-binding implementation. Both cover and inline uploads retain the PNG/JPEG and size checks; actual stored bytes are verified independently of client declarations. Known invalid uploads are cleaned up when safe; transient editorial provider failures are retryable without deleting media. Permission or token mismatches cannot finalize another actor's upload. Revocation prevents finalization. Uploads that never reach finalization cannot be presumed safe to destroy; no background orphan cleanup is enabled.

To test locally, use disposable PostgreSQL and synthetic provider configuration as in `tests/news-media.integration.test.ts` and `tests/news-media-browser-fixture.ts`. The browser acceptance script `apps/internal-dashboard/scripts/news-media-browser-smoke.mjs` accepts `MEDIA12_TEST_PRODUCTS=0` or `1` for the current loopback-only public catalog fixture flag. The persisted CMS-controlled catalog switch remains #62; do not use the fixture flag in deployment.

## Cover attribution

A cover description (`thumbnailAltText`) and optional credit (`thumbnailCredit`, at most 300 characters) are saved on the working revision. Null or blank clears either field on a draft. An unchanged cover retains omitted attribution in a PATCH; replacing its URL or public ID clears omitted attribution. Using **Replace cover image** in the CMS clears stale attribution only after verified upload succeeds; errors and dismissal retain the old cover and unsaved fields. A successful new upload needs a fresh description. The server enforces an HTTPS cover and nonblank, non-punctuation-only alternative on submission and approval. Editors still verify that the description accurately represents the image. The public site displays only approved revision attribution, an optional visible credit, and matching Open Graph/Twitter alt; a legacy missing alt falls back to the article title. No old credit is invented. Private preview, comparisons and withdrawal preserve exact saved revision fields.

## Backend editorial asset registry

Only successfully finalized `news-image` uploads populate the active editorial registry; new editorial public IDs use a distinct namespace. Product and dosage icon upload responses and permissions remain independent. The registry stores exact verified delivery URL, provider/public ID, format, byte size, first verification time and optional rights/default credit. Repeated finalization of a valid token returns the same persisted URL/time even if storage is temporarily unavailable. Token kind, actor, expiry and current grants remain mandatory. Invalid verified-byte checks reserve a non-active cleanup tombstone; transient provider read failures are not proof of bad bytes and do not delete the object.

A saved revision stores every cover, gallery and sanitized inline placement separately. Asset defaults never overwrite revision-specific alt or credit. Reuse counts occurrences, including private drafts, historical versions, withdrawn or soft-deleted stories. Exact verified URLs link automatically; URL aliases, transformed, external or mismatched legacy IDs remain unresolved rather than guessing their origin. The usage API includes exact/hinted unresolved matches marked as unresolved; only linked placements contribute to `usageCount`.

Role permissions: `news.view` plus `media_assets.view` for search/detail/usage, `media_assets.update` for rights/default credit, and `media_assets.delete` for deletion (write grants also require asset view). Publishing editor receives view/update; administrators receive delete. Usage responses include story/version/state/placement, not body text. List and usage use a stable ID cursor; see `media-registry.http`.

Before removing an asset, the API checks all revision placements and catalog references transactionally. The short global registry epoch write serializes reference changes and deletion; stale serializable writers retry. This deliberately favors correctness over concurrent write throughput for the MVP; monitor lock contention before sharding the guard. The asset becomes a non-active tombstone before provider deletion; attempts to reuse it fail. A referenced asset returns 409 before any provider call. Deletion also fails closed for incomplete legacy inventory or unresolved same-host aliases (possible shared object, not a resolved identity). Verified provider deletion marks the tombstone DELETED; explicit retry after DELETE_FAILED is allowed, interrupted DELETING requires operator reconciliation with storage before proceeding. Never physically delete registry rows or recycle an editorial public ID. Arbitrary remote aliases cannot be inferred; keep unresolved references and investigate before deleting.

Run `pnpm --filter backend-api media:inventory` on the intended database for a read-only, paged dry run of exact placements (output contains private revision URLs, keep it private). After review, `--apply` explicitly links exact known assets and marks indexed revisions in short transactions, retaining unresolved URLs. This does not synthesize assets, change content/attribution, publish, or contact storage. Do not run apply against live data without authorization and a backup. No cleanup schedule is enabled by this issue.

## CMS media library and reuse

Open **News & Insight Management → Media Library** with both news view and media asset view permission. Search is server-side and pages follow the API's opaque ID cursor. The default list shows active assets; view other lifecycle states with the status filter. “Bytes verified” describes successful upload validation, not a rights decision. Review rights and attribution independently. The usage details include the exact saved revision, placement, status, and unresolved matches; a count is linked placements, not unique articles. A zero count is not assurance of deletion: the server checks historical revisions, catalog usages, unindexed inventory and concurrent writes. A 409 leaves the asset intact, explains why deletion was blocked and refreshes the list and usage. Metadata edits change reusable defaults only.

In the article form, **Choose existing cover image** and **Choose existing inline image** use the same library without another upload. Cover alt and credit are saved with the draft; the credit starts with the asset default and remains editable or clearable. Inline alt is explicitly entered and persisted with the image in sanitized rich text. Cancelling the picker leaves the unsaved form untouched. File upload remains available only to users with the separate upload grant. For ordered galleries (#58/#61), reuse the `MediaPicker` `placement="gallery"` contract: its callback gives the selected asset, placement-specific alt and optional credit. The ordered-gallery form and persistence belong to those planned tasks; this issue does not implement them early.

The local browser acceptance script `apps/internal-dashboard/scripts/news-media-picker-smoke.mjs` uses a disposable loopback PostgreSQL database named `media56_*` and the synthetic storage fixture. It exercises list search and cursor pagination, loading, empty and retry states, role checks, real draft save/reload and a server-blocked deletion. Never point it at a live database or provider.
