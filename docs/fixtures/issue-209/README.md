# Issue #209 — NMDC public reader refresh

## Audit and direction

- The homepage used a large blue marketing introduction before the lead story, and the original news cards were equal-weight shadowed panels. Readers had to scroll before reaching the actual story.
- Archive category filters wrapped across multiple rows on narrow screens, pushing results down. Long article headings and share/correction actions needed a tighter mobile arrangement.
- The old portal logo and blue/red palette no longer matched the owner's supplied black/coral wordmark.
- The relevant [Inkbyte reference](https://dribbble.com/shots/25970635-Inkbyte-News-Portal-Website) uses one large editorial crop, a compact adjacent story column and a high-contrast action inset into the thumbnail corner. NMDC borrows the visual relationship, not artwork or the original layout pixel-for-pixel. The reference arrow suggests opening a story; NMDC uses an explicit share icon and accessible button label instead.

TasteSkill's `style.mjs site` recommended unequal editorial story weight (dispatch/feature). Use the existing Tailwind system, named type scale and shared Button instead of generated templates. The supplied wordmark is displayed unchanged, with its whitespace framed in CSS. The sampled near-black is approximately `#141414` and coral `#E35436` (brand-400). Primary button and link shades are darker for white-background and white-label contrast. Existing fonts, navigation behavior, editorial semantics, roles and catalog gating are retained. No AI Slop guidance informed shorter functional copy; no invented stories or newsroom claims.

## Synthetic production-build previews

These screenshots use the opt-in local mock API (`EDITORIAL_UI_FIXTURE=1`) and the existing fixture font hook, not real staging data, account sessions or reference imagery. Actual configured production typefaces remain unchanged.

| View | Preview |
|---|---|
| Homepage (390 px) | [Mobile](home-mobile.png) |
| Homepage (1440 px) | [Desktop](home-desktop.png) |
| Search/archive (390 px) | [Mobile](archive-mobile.png) |
| News article (390 px) | [Mobile](article-mobile.png) |

The image controls operate real canonical sharing (native sheet, clipboard, or manual selection). Titles still open articles; search uses the existing GET archive URL. Images have stable crops and retain supplied alt text; missing images use a neutral fallback. The lead remains distinct from the three latest stories. Reader sections render immediately rather than waiting for staggered motion.

## Local verification

- pnpm 9.9.0 frozen-lockfile filtered install; shared schema build; UI and Next.js type checks; Next.js production build passed.
- Focused editorial UI browser checks: 23 passed at 320, 390, 768 and 1440 px, including no page overflow, 44 px share targets, thumbnail fallback, native/manual canonical sharing, home search and detail action.
- Existing article share/route/metadata suite: 138 passed with the baseline fixture (including keyboard, cancellation, duplicate suppression, clipboard failures, canonical URL and historic ID). The initial attempt combined the opt-in image fixture with a pre-existing no-thumbnail metadata assertion, so it was rerun with the correct baseline fixture.
- Local Chromium provided by an isolated temporary package because the preinstalled chromium symlink was missing its executable. The first focused test contained a selector quoting defect fixed before the final 23 checks.
- No hosted actions, database migrations, production or staging requests or deploys. Existing direct cross-origin mock breaking-news polling logs CORS warnings; these are fixture-only and the same-host staging configuration is untouched.
- Existing full public navigation/reader/catalog-off regression: 290 checks passed.
- Reader accessibility journey: 69 checks passed (keyboard focus/return, accessible names and alt, share fallback, correction workflow, 320 px reflow). Headless Chromium did not apply native browser zoom; the scripted reflow checks passed, but native browser zoom still needs manual verification.
- TasteSkill `look.mjs` reviewed the trusted synthetic loopback app at 1440×900 and 390×844: zero findings in both views. Inspected the desktop/mobile overview and refined immediate rendering, compact spacing, category scrolling and title navigation. Generated reports remain local.
- Existing full public navigation/reader/catalog-on regression: 298 checks passed; catalog visibility and existing product routes preserved.
