# NMDC Feed branding and publication checklist

Use **NMDC Feed** for the public brand, headings, titles, and logo. Use **NMDC CMS** for the content management application and **NMDC email**, **NMDC account**, or **NMDC password** in functional authentication copy. The repository's shared UI contains a simple editable
wordmark and app icon; replace them with approved brand assets when available.

The public homepage is driven by published API results. It deliberately does
not invent articles or display old sample products when the backend is
unavailable. About and editorial information are now portal-focused. The two
legacy about URLs redirect to the new neutral paths so existing bookmarks
continue to work.

## Before a public launch

- Configure the real public/API/dashboard URLs via the existing environment
  variables; do not point the new portal at an old deployment by accident.
  Set `NEXT_PUBLIC_PUBLIC_URL` to the approved canonical public origin in
  production and previews. Article canonicals, Open Graph and reader share
  links use this configured origin, never the incoming request host.
- Confirm the editorial publication locale before setting optional
  `NMDC_PUBLICATION_LOCALE` (Open Graph language_TERRITORY, for example
  `id_ID` only if approved). No inherited Nigeria locale is emitted by
  default; the English interface keeps its existing HTML language until
  localization is implemented. Confirm domain and legal publisher separately;
  the public schema identifies the NMDC Feed brand, not a fabricated company.
- Confirm the SMTP sender name and the recipient for contact enquiries in the
  actual deployment configuration. The example files and default email
  templates use the NMDC Feed brand, but existing environment values override
  defaults.
- Review the published CMS records, categories, product data and uploaded
  media separately for old brand references. The code rebrand intentionally
  does not rewrite a live database, change uploaded asset IDs, or alter
  authentication/permissions and migration history.
- Review and approve the privacy notice, terms, and the cookie and accessibility
  statements with the actual portal operator. The privacy and terms drafts
  do not assert a corporate affiliation, postal address or support email.
- Verify the approved brand assets, domain, contact details, public content
  and access flows before deployment.

## Publication policies: sign-off required (#26)

The current public policy routes are `/about`, `/about/editorial`,
`/privacy-notice`, `/cookie-notice`, `/terms-of-use`, and `/accessibility`.
The editorial and legal notices are explicitly drafts. Do not remove those
status labels or claim compliance until the appropriate owner reviews the
actual production configuration and approves the final wording.

| Review area | Observed implementation / pending decision | Required sign-off |
| --- | --- | --- |
| Editorial identity | Public content is NMDC Feed; reviews promote approved revisions. No verified operator or editor identity has been supplied. | Publication owner confirms legal operator, editorial responsibility, sourcing, corrections, AI disclosure and sponsorship standards. |
| Corrections and contact | Article link prefills the canonical public article URL; contact writes one submission. Inbox delivery/retry is tracked in #71. No verified email/phone/address or response SLA. | Confirm independently monitored recipient, escalation/retry and corrections procedure, and test inbox delivery. |
| Sourcing and sponsorship | Current public article DTO does not expose structured source or sponsorship fields. | Approve attribution, source verification and visible sponsorship/affiliate labels and enforce before publishing sponsored content. |
| Data | Contact fields (including optional article URL), user account fields and professional profile/verification data exist. | Confirm data controller/contact, purposes, rights/request process, retention/deletion, access controls, legal jurisdiction and final notice. |
| Cookies and services | HttpOnly session cookie, non-secret sign-in hint, SameSite=Lax/Secure in production; Google Sign-In, contact reCAPTCHA, external fonts; configured media storage, API hosting, email and rate limiting. No first-party analytics integration identified in source. | Audit actual deployed cookies, third-party scripts/vendors, data transfers, analytics/advertising and any consent/preference requirements; enable no new trackers without review. |
| Accessibility | Responsive layouts, headings, labelled form and error states, keyboard/anchor checks for changed pages. | Approve accessibility target, complete site-wide keyboard/assistive-technology/contrast checks including auth/CAPTCHA and third-party media, and define feedback handling. Do not assert WCAG conformance without evidence. |
| Terms | Draft service guidance, not binding terms. | Confirm legal terms, reuse/rights, operator identity, governance and complaint process. |

Record the reviewer, approval date, policy revision and verified deployment
configuration in the release checklist. Re-review affected notices whenever
the data flow, vendors, sponsorship or tracking changes. Do not substitute
invented company details, contact addresses or a blanket no-tracking claim.


## NMDC Feed public reader design system

The public reader uses semantic Tailwind utilities backed by theme variables in `apps/public-site/src/app/globals.css`. Light mode is the default. The `.dark` class sets night mode. Components should use `reader-background`, `reader-surface`, `reader-text`, `reader-muted`, `reader-border`, `reader-accent`, `reader-accent-wash`, `reader-secondary`, `reader-secondary-wash`, `reader-on-secondary`, `reader-focus`, and `reader-footer` rather than repeating color values.

| Role | Light | Night |
| --- | --- | --- |
| Background / text | #FFFFFF / #141414 | #141414 / #F5F5F5 |
| Surface | #F5F5F5 | #222222 |
| Muted / border | #525252 / #E5E5E5 | #B8B8B8 / #383838 |
| Accent action | #B83B24 | #F28B72 |
| Accent wash | #FFF5EF | #35221E |
| Secondary / on-secondary | #0F766E / #FFFFFF | #5EEAD4 / #0B302B |
| Secondary wash | #E6F5F2 | #183A36 |
| Footer | #141414 | #35221E |

Use dark text on the bright secondary wash and the dark on-secondary color over the night teal. Normal text needs 4.5:1 contrast; large text and essential UI need 3:1. Brand logo coral (#E35436) is for the mark, not small text.

Typography uses Manrope ExtraBold for display 48/58 and H1 36/44, Raleway Bold for H2 28/36 and H3 24/32, Manrope Bold for H4/H5, and Inter for body text. Use the named `text-display`, `text-heading-*`, `text-body-*`, `text-caption`, and `text-overline` utilities. Keep heading semantics independent from their visual token.

Theme preference is local to this browser. With no saved choice it follows `prefers-color-scheme`; the pre-paint script applies the saved/system value before rendering. Theme changes must tolerate disabled local storage and avoid writing server/user records. Verify system light/dark, explicit opposite choice, reload, and the reset to system behavior.
