# NMDC Feed — Media & News Portal

**Launch requirements · 30 December 2026 · Repository audit at `838fec5`**

NMDC Feed helps readers find, read and share trustworthy coverage without an account. NMDC CMS lets staff prepare a story privately, review its sources and images, publish it at a stable URL and correct it without losing the original publication date.

**Launch scope.** News, health coverage, analysis and visual stories lead the portal. Keep an optional general product catalog controlled by one CMS setting, **Show products**. Remove medicine-specific content from the reader and editor experience. Professional NMD verification is retired by owner decision (#69); public signup remains available with human administrator approval (#70). The [sitemap](sitemap.md) and [project overview](project-overview.md) describe the existing routes until cutover.

## Who can do what

| Audience | Launch workflow |
| --- | --- |
| Reader | Browse and share stories, explore sections, search and report corrections. When products are visible, browse published products by category without signing in. |
| Reporter | Save and preview drafts, upload images, add attribution and sources, submit for review and respond to feedback. |
| Editor | Review a specific version, request changes, publish, select the lead story, correct or withdraw a story. |
| Catalog editor | When the catalog is enabled, manage general products and categories within assigned permissions. News publishing and catalog editing have separate grants. |
| CMS administrator | Invite and disable staff, assign permissions, manage sections, review publication history and control **Show products**. Publishing requires an explicit grant. |

## Repository audit

### Keep and extend

| Existing capability | What the code provides |
| --- | --- |
| [News listing](../apps/public-site/src/app/news/page.tsx) and [article page](../apps/public-site/src/app/news/[slug]/page.tsx) | Server-rendered cards, title search, category filters, pagination, slugs with numeric ID fallback, bylines, related articles, canonical links, social metadata and NewsArticle structured data. |
| [News service](../apps/backend-api/src/modules/v1/news/news.service.ts) and [CMS form](../apps/internal-dashboard/src/pages/news/NewsForm.tsx) | Title-only drafts, category selection, rich text, publication, return to draft, soft deletion and optional stale-edit checks. Public queries require published, undeleted rows. |
| [Staff and roles](../apps/internal-dashboard/src/routes/dashboardRouteRegistry.ts) and [permissions](../packages/shared-schema/src/v1/permissions.ts) | Staff invitations, session handoff, permission-based navigation and API authorization. Extend these for newsroom roles. |
| [Shared schemas](../packages/shared-schema/src/v1), [UI](../packages/ui), [storage](../apps/backend-api/src/modules/v1/media) and [cache refresh](../apps/backend-api/src/lib/public-site-revalidation.ts) | Reuse the API contracts, design system, signed image uploads, rich-text sanitization and tagged Next.js cache. Keep the existing three apps. |

### Fix before launch

These findings describe the audited revision. The final column defines the regression check for each fix.

| ID | Finding | Required result |
| --- | --- | --- |
| F1 | [NewsForm](../apps/internal-dashboard/src/pages/news/NewsForm.tsx) and the [rich-text editor](../apps/internal-dashboard/src/components/RichTextEditor.tsx) use `uploadProductImage`. The [media router](../apps/backend-api/src/modules/v1/media/media.router.ts) requires `products.update`. | Add a news image kind and editorial upload permission for signing and finalizing. A reporter with no product grants can add cover and inline images. A read-only user cannot upload. Preserve existing image URLs. |
| F2 | The [news router](../apps/backend-api/src/modules/v1/news/news.router.ts) uses create or update grants for publication. The [update schema](../packages/shared-schema/src/v1/news.ts) accepts a status-only change and the service skips full publication checks on general updates. | Require `news.publish` for every change to public content, including create-as-published, edits, withdrawal and deletion. Validate the resulting record after sanitization. Reject incomplete or unauthorized writes without changing the live story. |
| F3 | [Save as draft](../apps/internal-dashboard/src/pages/news/newsFormSchema.ts) unpublishes a live story. Publishing again resets `publishedAt`, and the publish contract omits `metaDescription`. The [edit page](../apps/internal-dashboard/src/pages/news/NewsEditPage.tsx) decodes cached content in place. | Stage edits separately. Publish the reviewed text and description together, preserve the first publication time and slug, and display a separate update time. Reopen text containing `50%` without errors. Reject stale saves with a recoverable conflict. |
| F4 | [NewsSearchBox](../apps/public-site/src/app/news/NewsSearchBox.tsx) rebuilds the query without `page` after 400 ms. The article share icon has no action. Numeric-only slugs conflict with [ID lookup](../apps/public-site/src/lib/publicApi.ts). | Opening a filtered page 2 stays there after the debounce and browser Back. Only a filter change resets the page. Share or copy the canonical URL. Reserve numeric paths for legacy IDs and test numeric headlines. |
| F5 | The [contact form](../apps/public-site/src/app/contact/_components/ContactForm.tsx) posts to `/api/v1/public/contact`. The [mount](../apps/backend-api/src/modules/v1/routes.ts) and [router](../apps/backend-api/src/modules/v1/public/contact.router.ts) append `contact` twice. The [service](../apps/backend-api/src/modules/v1/public/contact.service.ts) only stores submissions. | Match the documented POST path. A valid submission returns 201, is stored once and reaches the editorial inbox. Test validation, CAPTCHA, rate limits and notification retry without duplicating the submission. |
| F6 | The [API configuration](../apps/backend-api/src/config/env.ts) previously accepted a 16-character revalidation secret. The [site handler](../apps/public-site/src/app/api/revalidate/route.ts) requires 32. Failed refreshes can leave the one-hour fallback in effect. | Align both to a minimum of 32 characters; follow the [public cache readiness and recovery runbook](public-cache-recovery.md). Alert on failed refreshes and retry the affected cache tag without repeating the editorial action. Verify updates and withdrawals on already cached pages and the sitemap. |
| F7 | [Category deletion](../apps/backend-api/src/modules/v1/news-categories/news-categories.service.ts) lacks a usage check. At the original audit, news lists selected entire bodies and the [public router](../apps/backend-api/src/modules/v1/public/news.router.ts) logged results. | Require reassignment before retiring an in-use section. Send [bounded excerpts on lists](news-list-excerpts.md), preserve full bodies on detail pages and prohibit full-record logging. |

## P0 · Launch features and acceptance criteria

### Reader experience

| Feature | Acceptance criteria |
| --- | --- |
| News homepage | Lead the [homepage](../apps/public-site/src/app/home-hero.tsx) with one editor-selected story, latest news and section highlights. Optional product cards appear below the news only when enabled. Fall back to the newest published story if the lead is withdrawn. Avoid duplicate cards and distinguish empty results from a service outage. |
| Sections and search | Keep `/news` and its existing query links. Add `/section/:slug` for each active news category. Search headlines and summaries, retain filters across pages and offer a clear reset when empty. Editors can rename a section without breaking links. |
| Articles and photo stories | Keep `/news/:slug`. Show the headline, summary, section, byline, published and updated dates, lead image, body, sources where applicable, related stories and share action. A photo story supports ordered images, captions, credits, alt text and keyboard navigation. Images remain readable on mobile. |
| Reader trust and contact | Keep About, Editorial Standards, contact and policy pages. Explain sourcing, corrections and sponsorship labels. Link each article to a correction form with its URL prefilled. Offer news tips, corrections, partnerships and general feedback. Show confirmation or actionable errors. |
| Search visibility | Keep canonical URLs, social cards and structured data consistent with the visible story. Include public sections and published stories in XML. Apply the catalog visibility rules below to product URLs. Exclude drafts, previews, withdrawn items, retired routes, staff and account pages. Keep search results out of the index. |

### Newsroom and administration

| Feature | Acceptance criteria |
| --- | --- |
| Draft and review | A title is enough to save. Staff can preview the reader layout privately. A reporter submits a version for review. An editor can return it with a reason or publish it. Editing a submitted version requires fresh review. Preview content never enters public caches or discovery. |
| Publication and corrections | Require title, active section, byline, cover image with alt text, and meaningful sanitized body or a complete photo sequence. Record the actor, version and time. A correction keeps the previous version live until approved and shows a dated correction note when material. Withdrawal is a separate confirmed action. |
| Media management | Reuse signed uploads. Editors can find and reuse images, record credit and usage rights, set captions and placement-specific alt text, reorder a gallery and see where assets are used. Block deletion of referenced assets. |
| CMS overview and curation | Replace product and NMD widgets with drafts, items awaiting review and recent publications. Each count opens its filtered list. Editors can select or clear a published lead. Reporters cannot change placement. |
| Staff and permissions | Preserve invitations, sign-in, recovery, session handoff, roles and staff disablement. Enforce permissions in both the dashboard and API. A disabled account loses access. Assigning a public byline never grants CMS access. |

**Publication model.** Keep the story identity and public URL stable. Store revisions separately from the current public version. A working revision moves from draft to review, then back for changes or into publication. Public reads use only the approved live version. Record withdrawal and re-publication in the history. Migrate existing published rows into initial live versions with their original IDs, slugs and dates.

### Optional general product catalog

The feature map covers the public catalog (B01), CMS products (B02), categories (B03), medicine-specific fields (B04–B05), APIs (B06–B07) and navigation (B15). These are the launch requirements for those rows.

One site-wide **Show products** setting controls the public site, CMS and catalog APIs together. Only a CMS administrator can change it. Save the value across sessions and deployments. Keep the setting accessible when the module is hidden. The proposed initial state is **off** until staff review the existing records. If the setting cannot be read, hide the catalog and keep news available.

| Surface | When on | When off |
| --- | --- | --- |
| Public site | Show Products in desktop and mobile navigation and the footer. Serve `/products`, category filters and `/products/:id`. Display cards only for active, published, undeleted products. | Omit product links, cards, filters and catalog fetches. Direct product page requests return 404. |
| CMS | Show product and category lists, forms and actions according to the staff member’s grants. Keep the main overview focused on news. | Hide both modules and block direct access to their routes. Preserve products, publication states, categories, assignments, media and permissions. |
| Public and admin APIs | Enforce existing permissions on admin operations. Public list, latest, detail and category endpoints expose only eligible content. Authorized staff can still edit drafts. | Reject direct public and admin catalog requests, including mutations, before reading or changing records. The settings endpoint remains available to authorized administrators. |
| Search and cache | Include eligible product URLs in the sitemap. Refresh affected pages after publication, edits and visibility changes. | Remove product URLs from the sitemap and invalidate cached listings, detail pages, homepage and navigation. Previously cached responses must no longer expose the catalog. |

**General product publishing.** Keep draft, publish and deactivate actions. Use name, category, description and images for the general product form. Update the [shared product contract](../packages/shared-schema/src/v1/products.ts), API validation and CMS together so an editor can publish without dosage, indication, composition, medicine packaging, ATC classification or warnings. Keep product categories independent of news sections. Never publish or reclassify existing medicine records automatically.

**Authenticated feed exception (B07).** The [open product list](open-product-list.md) at `/api/v1/open/products` is a separate integration. Identify consumers and agree on migration or shutdown before changing its contract. Keep its authentication and permission checks during the transition. Resolve that dependency before rollout so this endpoint cannot expose hidden content after cutover.

## What to remove or repurpose

| Area | Recommended change | Preserve or check first |
| --- | --- | --- |
| Medicine-specific content | Remove dosage forms, dosage instructions, medicine warnings, clinical fields and obsolete source sample products (see [legacy cleanup inventory](legacy-source-cleanup.md)) from general catalog views and editing flows. Retain reusable product and category functionality. | Resolve F1 so editorial uploads work independently. Preserve historical data, image references and the publication status shared with news. Check B07 consumers before retiring legacy fields. |
| Professional access | Retire `/nmd-access`, `/dashboard/nmd/*`, `/dashboard/nmd-requests/*`, professional profile and review APIs, related notifications, navigation and permissions. Keep public signup with explicit human administrator approval before account-specific access (#70); public reading remains anonymous and public signup never grants CMS permissions. | Staff and professional fields share [UserProfile](../apps/backend-api/prisma/schema.prisma). Preserve staff fields, existing identities and onboarding. Check registration and Google account creation separately from staff sign-in. Pending/rejected users may sign in only to check status or use recovery; approved readers receive only their public account details. CMS administrators review a separate queue with a recorded actor and timestamp. |
| Corporate navigation and copy | Update the [navbar](../packages/ui/src/components/TopNavbar.tsx), [footer](../packages/ui/src/components/SiteFooter.tsx), dashboard and contact links. Show product links only when enabled and remove NMD entry points at cutover. Merge `/our-impact` into About and `/science-quality` into Editorial Standards. Replace business and distribution topics in the form, [contract](../packages/shared-schema/src/v1/contact.ts) and database. | Redirect equivalent pages, retain the two existing legacy About redirects, and use a clear retirement response for pages with no replacement. Keep historical submissions readable. Confirm the publication locale before replacing the inherited `en_NG` metadata. |

### Implementation order

1. **Separate shared dependencies.** Inventory catalog API consumers, staff sign-in paths, mixed profiles and media references. Add news upload and publish permissions to contracts, seeds and roles. Test a newsroom account with zero product permissions.
2. **Make publishing dependable.** Resolve F2–F7, add revisions and private preview, then migrate existing stories. Update shared schemas, request examples, cache invalidation and tests alongside API changes.
3. **Adapt the catalog.** Separate general product validation from medicine fields, implement the shared setting and API checks, then connect the CMS, navigation, public pages and sitemap. Test both settings with existing data and resolve the authenticated feed transition.
4. **Switch the portal and CMS.** Ship the newsroom overview, homepage, sections, galleries and contact flow. Remove retired navigation, routes, background queries and sitemap entries together. Update the [overview](project-overview.md), [sitemap](sitemap.md), README and [module contracts](dashboard-module-contracts.md) at cutover.
5. **Retire unused services.** After verifying consumers and rollback, remove obsolete hooks, API routes, grants, seed entries and unused assets. Follow the [migration runbook](migration-rollout-runbook.md) for any later data changes. Preserve migration history and backups. No database deletion is required for launch.

## After launch

| Priority | Feature and completion check |
| --- | --- |
| P1 · Distribution | Publish an RSS feed of canonical live stories. Add scheduled publication with timezone-aware preview, cancellation and retry. A scheduled story appears once at the chosen time. |
| P1 · Discovery | Add author pages, topic tags, full-text search and a time-limited breaking-news banner. Only live stories appear in archives and expired banners disappear automatically. |
| P1 · Multimedia | Add video stories with an approved player, poster, captions and transcript. Keep the article readable if playback fails. |
| P2 · Audience | Evaluate opt-in newsletters, saved stories, podcasts and most-read rankings against demand and staffing. Define moderation and account needs before considering comments. |

Journals, community Spaces and posts, and the AI assistant remain outside scope.

## Launch checks and measurement

The [launch measurement dictionary and operating thresholds](launch-operating-thresholds.md) define reproducible synthetic examples, denominators, proposed freshness targets, and incident ownership. Actual production measurement and alert activation require separate release approval.

- **Editorial rehearsal.** Invite a reporter, upload an image, submit, return, approve, publish, correct and withdraw a story. Check direct API permissions and anonymous access by ID and slug, home, search, section, related stories and sitemap at each transition.
- **Catalog rehearsal.** With the setting on, publish a general product without medical fields, leave another in draft and warm the listing, detail, homepage and sitemap caches. Switch off, refresh and verify every surface in the table, including direct API requests. Confirm a non-admin cannot toggle the setting. Switch on again and verify the same IDs, images, category assignments and draft visibility. Repeat a news upload and publication in both states with no product grants.
- **Reader rehearsal.** Test mobile and keyboard navigation, descriptive image text, gallery controls, copied links, filtered pagination, failed requests and a correction delivered to the newsroom. Use the shared Button, theme and typography from [project conventions](../AGENTS.md).
- **Operations.** Complete the [branding checklist](branding.md), confirm domain, language, sender, inbox, assets, rights and policy copy, and check older records for inherited branding. The [sitemap generator](../apps/public-site/src/app/sitemap.ts) currently caps each collection at 5,000 records. Split the sitemap before reaching that limit.
- **Test baseline.** TypeScript checks passed across all five workspaces. Focused slug and rich-text tests passed. The [media upload test](../apps/backend-api/tests/media-direct-upload.test.ts) references an undefined `doc` in its rejection case. Repair that test and add coverage for editorial upload grants. The workflow checks above still require staging verification.

| Question | Proposed measurement |
| --- | --- |
| Can staff publish reliably? | Count successful terminal publication attempts divided by all terminal attempts; separate validation, denied, conflict and service outcomes, with pending/unobserved instrumentation separate. See [measurement contract and report](launch-measurement.md). |
| How quickly do changes reach readers? | Measure time from approval to a fresh anonymous read of the new version or withdrawal. Proposed launch target is 95% within 60 seconds. |
| Can readers find useful coverage? | Track completed search zero-result and search-to-open rates, one result open per search, plus lead and section referrals. No raw queries, URLs or persistent identifiers. Production analytics remains disabled until consent/destination approval; see [discovery measurement](discovery-measurement.md). |
| Can readers reach the newsroom? | Compare stored submissions with confirmed SMTP acceptance (not guaranteed inbox arrival), unresolved deliveries and retry outcomes. |

### Reader feedback delivery

A valid contact submission and its unique delivery outbox commit together. A protected scheduler processes the queue with bounded retries and records SMTP acceptance, definitive failures and uncertain outcomes. Operators reconcile uncertain outcomes using an audited decision; no silent resend, no contact data in logs and no production test email. See [delivery and recovery](contact-delivery.md).
