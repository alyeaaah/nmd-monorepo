# Reader accessibility QA — S03-07 (#46)

Scope: keyboard navigation, search and section discovery, reading and sharing,
news feedback/correction on the public portal. This is a repeatable browser
regression checklist, **not** a claim of WCAG conformance.

## Isolated run

Node 24 and the pinned pnpm version from the repository. Use a disposable
checkout and an installed Chromium/Chrome binary. The tested local browser
reports HeadlessChrome/158.0.8127.0 (Linux x86_64; CDP protocol 1.3).
No external CAPTCHA, SMTP, production API or database is used by the browser
test. The public API fixture is deliberately local; do not point this harness
at production. The separate backend review integration test uses disposable
PostgreSQL, including approved thumbnail alt text returned to cards.

```bash
pnpm install --frozen-lockfile
pnpm --filter @repo/shared-schema build
pnpm --filter backend-api prisma:generate
pnpm type-check

export NEXT_PUBLIC_API_URL=http://127.0.0.1:8081
export API_UPSTREAM_URL=http://127.0.0.1:8081
export NEXT_PUBLIC_DASHBOARD_URL=http://127.0.0.1:5174
export NEXT_PUBLIC_PUBLIC_URL=http://127.0.0.1:5173
export NEXT_PUBLIC_GOOGLE_CLIENT_ID=fixture-client.apps.googleusercontent.test
export NEXT_PUBLIC_CAPTCHA_ENABLED=false  # synthetic local fixture only
export NEXT_PUBLIC_CAPTCHA_SITE_KEY=fixture-site-key
export READER_A11Y_FIXTURE=1             # test-only mock data
export CHROME_BIN=/usr/bin/google-chrome-stable
export RUNNER_TEMP="$(mktemp -d)"
node apps/public-site/scripts/mock-public-api.mjs &
fixture_pid=$!
trap 'kill "$fixture_pid" 2>/dev/null || true' EXIT
curl --retry 20 --retry-connrefused --retry-delay 1 http://127.0.0.1:8081/health
pnpm --filter public-site build
(cd apps/public-site && node scripts/navigation-browser-smoke.mjs --verify-reader-a11y)
```

The runner starts and stops the production Next server and a temporary Chrome
process; the trap stops the mock API. Keep only test logs, selected screenshots
and `issue-46-ax-*.json` files from the temporary directory. Do not copy Chrome
profiles or credentials. The diagnostic `--diagnose-reader-a11y-before` mode
was run against the exact earlier #45 production bundle with the same new
synthetic fixture; it intentionally reports baseline findings rather than
enforcing final assertions.

## Checklist and expected results

| Step | Desktop (1440px) and narrow (390px) keyboard expectation |
| --- | --- |
| Skip and navigation | First Tab reveals Skip to main content; Enter focuses the main landmark. Desktop primary nav accessible by keyboard. Mobile menu opens on Enter, Tab reaches links, Escape closes and returns focus; reopen and Enter News. |
| Search and section | Tab to named search field, type `accessibility card`; debounce updates search and results. Tab to Synthetic Section filter; Enter retains search and category. Results heading and count/status exposed. |
| Article and image | Tab to descriptive Read more link and Enter. Follow category to permanent section; Tab and Enter back to the article. One H1, approved cover and card alt text, related article links (no generic Read More accessible name). |
| Share | Tab to Share article; Enter with synthetic native sharing unavailable and clipboard rejection; live status exposes manual copy, Tab to named readonly canonical URL, selected text equals the correct article URL. |
| Feedback | Tab and Enter Suggest a correction; topic and URL prefilled. Tab to submit empty form; first invalid field receives focus, field error is associated via aria-describedby and alert. Type synthetic name/email/message, submit; deterministic failed API response is announced, button re-enables. Shift+Tab back to message and keyboard retry; successful status and reset. |
| Reflow and motion | Effective CSS viewport widths 720, 360, 320px tested with real rendered page DOM; no whole-page horizontal scrolling across archive, section, article and contact. Under reduced motion, smooth scrolling and reveal animations are disabled. Intentional article tables may scroll internally, not the document. |
| Outage | Archive synthetic search outage returns an actionable alert with keyboard-reachable retry link; does not crash into generic 500. |

Record the exact versions/AT/browser and whether each path succeeds. The
accessibility snapshots are Chrome's browser AX tree (roles, names, invalid
properties, live status and focus); they are evidence of semantic exposure,
not audio from a physical screen reader. Fix observed localized regressions
without altering the editorial workflow or permission model.

## Baseline observed on #45

- No skip link or main target. Archive headings jumped from H1 to card H3.
- Card AX link was only “Read More”; list image repeated title instead of
  approved alt, and the category container lacked a navigation role.
- At 320px archive hero content was squeezed into a 50% column.
- Reduced-motion preference still reported smooth scrolling.
- Synthetic archive feed failure produced a generic HTTP 500, not a
  localized error or retry action.

The revised implementation adds the skip landmark target, semantic search
results heading/status and named category navigation, descriptive card
links and approved alt propagation (decorative image alt empty when no
approved text exists), two-edge focus styles, mobile hero reflow, accessible
contact flags, hidden menu target consistency, no smooth motion when reduced,
and a resilient archive alert. The previous and new browser screenshots and
AX snapshots accompany the PR.

## Remaining verification (before launch)

- Real browser-shell zoom 200% and 400%: headless CDP cannot reliably control
  Chrome's browser zoom. The 720/360px effective widths are reflow checks,
  **not** real zoom certification. Run Chrome desktop's actual menu Zoom on
  the same four routes, then check focus, content clipping and any internal
  table scroll.
- Manual assistive technologies: run the keyboard checklist with NVDA +
  Firefox/Chrome on Windows, VoiceOver + Safari on macOS/iOS, and TalkBack +
  Chrome on Android. Record announced navigation, result changes, share
  fallback, invalid field association and recovery. These combinations and
  real mobile touch/AT were not verified by the cloud Linux runner.
- Gallery keyboard/alt/caption checks: repeat when #60 integrates the actual
  public gallery; do not claim an unimplemented gallery has passed.
- Final operator accessibility target, contrast/AT audit, third-party CAPTCHA,
  auth and media behavior remain separate launch sign-off items in
  `docs/branding.md`. Synthetic API and mocked clipboard verify application
  behavior, not production external service accessibility.
