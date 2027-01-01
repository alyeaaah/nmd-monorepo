# S12-03 evidence: public responsive video player

The public article renders only complete, approved video metadata whose
poster matches the current approved cover. It keeps the poster and transcript
in the HTML even when JavaScript or the external player is unavailable.
The iframe is absent until the reader explicitly chooses to contact YouTube.
This one-player action is not stored as consent for future requests. There
is no automatic player, preconnect, tracking adapter or autoplay; initial
loading uses the shared approved YouTube privacy-enhanced ID builder.

The player area is reserved from the start. The caption language and
`cc_load_policy=1` are requested; readers may still have to use the provider's
caption control. A cross-origin iframe load event cannot prove that video
actually plays. Blocked verification and a simulated stalled request preserve
the transcript and article, and a 10-second timeout removes the stalled
iframe with a retry option. The existing canonical article URL, share control,
Article JSON-LD and poster metadata remain authoritative; no invented video
duration or upload date is added. Archive DTOs remain bounded and contain no
video transcript or iframe.

Cookie/Privacy Notice draft text describes optional provider contact.
Verify actual provider behavior, applicable preferences and final notice
before public launch. This change does not subscribe to any provider API or
activate a live deployment. Actual playback and caption availability with
the selected video should be checked by the human editor; local tests
deliberately intercept/block all third-party requests.

## Reproduction

Built Next production site + loopback API with a disposable PostgreSQL clone,
`NODE_ENV=test RBAC_TEST_DATABASE=1`, `issue93_*` DB name, restricted app
role, local next/API environment and `CHROME_BIN`.
`node apps/public-site/scripts/news-video-reader-smoke.mjs` creates synthetic
approved and private revisions through the actual API fixture. Browser
interception fulfills synthetic poster bytes and blocks/stalls video
requests without contacting YouTube.

No live data or service changes.

## Verified in cloud (2027-01-01)

- 5/5 workspace type checks; 98/98 CMS tests after extracting the shared
  provider URL helper; Next production build succeeded.
- 58 migrations unchanged, local cloned ledger and restricted runtime ACL
  smoke passed.
- Actual Chromium/API final run 14/14 checks (earlier 13/13 before improving
  keyboard jump and sticky-header spacing). Approved SSR transcript, private
  correction excluded, no provider before click, canonical/approved poster,
  mobile dimensions, keyboard playback and transcript jump, fixed URL/caption
  parameters, stable player region, blocked fallback, timeout, ordinary text
  story and archives without embeds or transcripts verified.
- Final 390px synthetic screenshots: `video-poster-mobile.png`,
  `video-transcript-mobile.png`. Both local tests intentionally block actual
  YouTube playback; no claim about live video availability.
