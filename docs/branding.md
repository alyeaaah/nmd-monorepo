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
