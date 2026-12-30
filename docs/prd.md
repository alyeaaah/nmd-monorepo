# NMDC Feed — Media & News Portal

**Proposed launch scope · 30 December 2026 · Repository audit at `838fec5`**

NMDC Feed helps readers find, read and share trustworthy coverage without an account. NMDC CMS lets staff prepare a story privately, review its sources and images, publish it at a stable URL and correct it without losing the original publication date.

**Scope change from the previous PRD.** Launch with news, health coverage, analysis and visual stories. Move the medicine catalog and NMD professional verification out of the portal. Those features still exist in the [current sitemap](sitemap.md) and [project overview](project-overview.md). Retiring them is a recommendation pending confirmation of any continuing business or API obligations. This plan preserves existing records and staff access.

## Who can do what

| Audience | Launch workflow |
| --- | --- |
| Reader | Browse the lead and latest stories, explore a section, search, share a link and report a correction. |
| Reporter | Save and preview drafts, upload images, add attribution and sources, submit for review and respond to feedback. |
| Editor | Review a specific version, request changes, publish, select the lead story, correct or withdraw a story. |
| CMS administrator | Invite and disable staff, assign permissions, manage sections and review publication history. Publishing requires an explicit grant. |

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
| F6 | The [API configuration](../apps/backend-api/src/config/env.ts) accepts a 16-character revalidation secret. The [site handler](../apps/public-site/src/app/api/revalidate/route.ts) requires 32. Failed refreshes can leave the one-hour fallback in effect. | Validate matching configuration at deployment, alert on failed refreshes and provide a retry. Verify updates and withdrawals on already cached pages and the sitemap. |
| F7 | [Category deletion](../apps/backend-api/src/modules/v1/news-categories/news-categories.service.ts) lacks a usage check. News lists select entire bodies and the [public router](../apps/backend-api/src/modules/v1/public/news.router.ts) logs the results. | Require reassignment before retiring an in-use section. Send bounded excerpts on lists, preserve full bodies on detail pages and remove full-record logging. |

## P0 · Launch features and acceptance criteria

### Reader experience

| Feature | Acceptance criteria |
| --- | --- |
| News homepage | Replace the [static hero and product grid](../apps/public-site/src/app/home-hero.tsx) with one editor-selected lead, latest stories and section highlights. Fall back to the newest published story if the lead is withdrawn. Avoid duplicate cards and distinguish empty results from a service outage. |
| Sections and search | Keep `/news` and its existing query links. Add `/section/:slug` for each active news category. Search headlines and summaries, retain filters across pages and offer a clear reset when empty. Editors can rename a section without breaking links. |
| Articles and photo stories | Keep `/news/:slug`. Show the headline, summary, section, byline, published and updated dates, lead image, body, sources where applicable, related stories and share action. A photo story supports ordered images, captions, credits, alt text and keyboard navigation. Images remain readable on mobile. |
| Reader trust and contact | Keep About, Editorial Standards, contact and policy pages. Explain sourcing, corrections and sponsorship labels. Link each article to a correction form with its URL prefilled. Offer news tips, corrections, partnerships and general feedback. Show confirmation or actionable errors. |
| Search visibility | Keep canonical URLs, social cards and structured data consistent with the visible story. Include public sections and published stories in XML. Exclude drafts, previews, withdrawn items, retired routes, staff and account pages. Keep search results out of the index. |

### Newsroom and administration

| Feature | Acceptance criteria |
| --- | --- |
| Draft and review | A title is enough to save. Staff can preview the reader layout privately. A reporter submits a version for review. An editor can return it with a reason or publish it. Editing a submitted version requires fresh review. Preview content never enters public caches or discovery. |
| Publication and corrections | Require title, active section, byline, cover image with alt text, and meaningful sanitized body or a complete photo sequence. Record the actor, version and time. A correction keeps the previous version live until approved and shows a dated correction note when material. Withdrawal is a separate confirmed action. |
| Media management | Reuse signed uploads. Editors can find and reuse images, record credit and usage rights, set captions and placement-specific alt text, reorder a gallery and see where assets are used. Block deletion of referenced assets. |
| CMS overview and curation | Replace product and NMD widgets with drafts, items awaiting review and recent publications. Each count opens its filtered list. Editors can select or clear a published lead. Reporters cannot change placement. |
| Staff and permissions | Preserve invitations, sign-in, recovery, session handoff, roles and staff disablement. Enforce permissions in both the dashboard and API. A disabled account loses access. Assigning a public byline never grants CMS access. |

**Publication model.** Keep the story identity and public URL stable. Store revisions separately from the current public version. A working revision moves from draft to review, then back for changes or into publication. Public reads use only the approved live version. Record withdrawal and re-publication in the history. Migrate existing published rows into initial live versions with their original IDs, slugs and dates.

## What to remove or repurpose

| Area | Recommended change | Preserve or check first |
| --- | --- | --- |
| Medicine catalog | Remove `/products` and detail pages, homepage queries, sitemap entries, product cards, sample [product data](../apps/public-site/src/data/products.ts), CMS products, product categories, dosage forms, warnings and catalog widgets. Retire the corresponding public and admin APIs. | Resolve F1 first. Move the shared publication status out of [products.ts](../packages/shared-schema/src/v1/products.ts) before removing its exports. Check consumers of the authenticated [open product list](open-product-list.md) separately and agree on a migration path. |
| Professional access | Retire `/nmd-access`, `/dashboard/nmd/*`, `/dashboard/nmd-requests/*`, professional profile and review APIs, related notifications, navigation and permissions. Remove public self-registration for an anonymous readership. | Staff and professional fields share [UserProfile](../apps/backend-api/prisma/schema.prisma). Preserve staff fields, existing identities and onboarding. Check registration and Google account creation separately from staff sign-in. |
| Corporate navigation and copy | Update the [navbar](../packages/ui/src/components/TopNavbar.tsx), [footer](../packages/ui/src/components/SiteFooter.tsx), dashboard and contact links. Merge `/our-impact` into About and `/science-quality` into Editorial Standards. Replace business and distribution topics in the form, [contract](../packages/shared-schema/src/v1/contact.ts) and database. | Redirect equivalent pages, retain the two existing legacy About redirects, and use a clear retirement response for pages with no replacement. Keep historical submissions readable. Confirm the publication locale before replacing the inherited `en_NG` metadata. |

### Implementation order

1. **Separate shared dependencies.** Inventory catalog API consumers, staff sign-in paths, mixed profiles and media references. Add news upload and publish permissions to contracts, seeds and roles. Test a newsroom account with zero product permissions.
2. **Make publishing dependable.** Resolve F2–F7, add revisions and private preview, then migrate existing stories. Update shared schemas, request examples, cache invalidation and tests alongside API changes.
3. **Switch the portal and CMS.** Ship the newsroom overview, homepage, sections, galleries and contact flow. Remove retired navigation, routes, background queries and sitemap entries together. Update the [overview](project-overview.md), [sitemap](sitemap.md), README and [module contracts](dashboard-module-contracts.md) at cutover.
4. **Retire unused services.** After verifying consumers and rollback, remove obsolete hooks, API routes, grants, seed entries and unused assets. Follow the [migration runbook](migration-rollout-runbook.md) for any later data changes. Preserve migration history and backups. No database deletion is required for launch.

## After launch

| Priority | Feature and completion check |
| --- | --- |
| P1 · Distribution | Publish an RSS feed of canonical live stories. Add scheduled publication with timezone-aware preview, cancellation and retry. A scheduled story appears once at the chosen time. |
| P1 · Discovery | Add author pages, topic tags, full-text search and a time-limited breaking-news banner. Only live stories appear in archives and expired banners disappear automatically. |
| P1 · Multimedia | Add video stories with an approved player, poster, captions and transcript. Keep the article readable if playback fails. |
| P2 · Audience | Evaluate opt-in newsletters, saved stories, podcasts and most-read rankings against demand and staffing. Define moderation and account needs before considering comments. |

Journals, community Spaces and posts, and the AI assistant remain outside scope.

## Launch checks and measurement

- **Editorial rehearsal.** Invite a reporter, upload an image, submit, return, approve, publish, correct and withdraw a story. Check direct API permissions and anonymous access by ID and slug, home, search, section, related stories and sitemap at each transition.
- **Reader rehearsal.** Test mobile and keyboard navigation, descriptive image text, gallery controls, copied links, filtered pagination, failed requests and a correction delivered to the newsroom. Use the shared Button, theme and typography from [project conventions](../AGENTS.md).
- **Operations.** Complete the [branding checklist](branding.md), confirm domain, language, sender, inbox, assets, rights and policy copy, and check older records for inherited branding. The [sitemap generator](../apps/public-site/src/app/sitemap.ts) currently caps each collection at 5,000 records. Split the sitemap before reaching that limit.
- **Test baseline.** TypeScript checks passed across all five workspaces. Focused slug and rich-text tests passed. The [media upload test](../apps/backend-api/tests/media-direct-upload.test.ts) references an undefined `doc` in its rejection case. Repair that test and add coverage for editorial upload grants. The workflow checks above still require staging verification.

| Question | Proposed measurement |
| --- | --- |
| Can staff publish reliably? | Count successful publication attempts divided by all attempts. Separate validation failures, permission denials, edit conflicts and service errors. |
| How quickly do changes reach readers? | Measure time from approval to a fresh anonymous read of the new version or withdrawal. Proposed launch target is 95% within 60 seconds. |
| Can readers find useful coverage? | Track the share of searches with zero results and the share followed by an article open. Compare lead, section and search referrals without recording raw health queries. |
| Can readers reach the newsroom? | Compare accepted submissions with delivered notifications and track unresolved delivery failures. |
