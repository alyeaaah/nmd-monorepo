# S12-02 evidence (NMDC CMS)

Provider confirmed by Zau on 2027-01-01: YouTube privacy-enhanced. The CMS uses
the approved provider/ID contract from #91, reuses the existing registered
cover media picker as poster, and keeps caption language and human attestation
beside the transcript. Changing the video ID or language clears the caption
attestation. Removing video requires confirmation and affects the next private
revision only, not the shared poster or approved version. A valid but incomplete
draft can be reloaded; malformed IDs and links cannot be saved.

The private preview still uses the exact authenticated saved revision,
never a dirty form value. The player is fixed-origin, no autoplay, and
requires an explicit staff click. The UI does not claim player availability;
transcript and article remain visible when playback is blocked. Browser tests
block every external HTTPS request (synthetic images are intercepted and
returned locally; playback is deliberately blocked). The test makes no real
YouTube requests. Actual public reader integration and player/fallback
verification belong to #93/#95.

## Verified in local cloud

- Exact 58-migration fixture, isolated clone of the earlier disposable DB,
  restricted runtime, migration preflight and ACL smoke passed.
- `pnpm type-check`: 5/5; `pnpm --filter internal-dashboard test`: 98/98;
  Vite production build succeeded.
- Actual Chromium CMS/API journey: 15/15 checks, two consecutive full
  passes. Reopened incomplete metadata, unsafe link blocked inline and on
  save, keyboard caption checkbox, cancelled poster replacement, selected
  registered cover, mobile width, private save/reload, dirty form vs saved
  preview, no iframe before click, blocked playback transcript, exact
  review summary, return/correct/approve, canceled removal and confirmed
  removal while preserving the live version and media asset.
- First runs exposed test harness issues (intercepting synthetic images,
  selecting the underlying page's Cancel rather than the modal, and modal
  transition state). The harness was corrected with blocked HTTPS interception,
  active modal selection and keyboard cancellation. No provider access,
  hosted CI, stage merge/deployment, or production change.

Synthetic screenshots from the final successful 390px browser run:

- `video-form-mobile.png`
- `video-preview-blocked.png`

Repeat using `apps/internal-dashboard/scripts/news-video-ui-smoke.mjs` with
a built CMS, `NODE_ENV=test RBAC_TEST_DATABASE=1`, a loopback
`issue94_*` PostgreSQL DB (58 migrations and restricted app role),
`CHROME_BIN`, and synthetic Vite URLs. The fixture rejects nonlocal and
non-disposable database names.
