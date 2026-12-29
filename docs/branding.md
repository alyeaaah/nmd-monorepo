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
