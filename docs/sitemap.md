# NMDC Feed and NMDC CMS route map

The current column describes GitHub main at `d4100c6`. The launch column describes the [PRD](prd.md) and open decisions below. Paths are relative to the portal origin. The portal rewrites `/dashboard` and its descendants to the CMS and, when configured, proxies `/api/v1/*` to the backend. Those rewrites preserve the browser URL. Each owner is the team responsible for checking the row at cutover.

## Public portal

| Current URL | Audience | Current destination and response | Launch destination and response | Test owner |
| --- | --- | --- | --- | --- |
| `/` | Reader | Homepage with news and product content | Same URL. Lead story, latest news and sections. Product cards below news only when enabled. | Portal QA |
| `/news` | Reader | Searchable and paginated listing | Same URL. Keep `q`, `categoryId` and `page` links as filtered listings, including bookmarked combinations. | Portal QA |
| — | Reader | `/section/:slug` has no page | New section URL for each active category. Renames preserve the old slug link through a direct redirect to the current slug. Unknown sections return 404. | Portal QA |
| `/news/:slug` | Reader | Published article by slug or numeric ID. Missing article reaches the not-found page. | Keep both URL forms and the canonical story URL. Show only the live revision. Drafts and withdrawn stories are unavailable publicly. | Portal QA |
| — | Reader | No general author archive | `/authors/:slug`, active profile and published stories only; missing/deactivated profile returns 404; pagination canonical. | Portal QA |
| — | Reader | No general topic archive | `/topics/:slug`, only active topic and approved live stories; canonical pagination, inactive/missing 404. | Portal QA |
| `/products` | Reader | Catalog with `q`, `categoryId` and `page` filters | Same listing when enabled. 404 when hidden. See B01. | Catalog QA |
| `/products/:id` | Reader | Published product detail or not-found page | Same URL for eligible products when enabled. 404 for hidden catalog or ineligible records. See B01. | Catalog QA |
| `/about` | Reader | About page | Same URL, including relevant content from Our Purpose. | Portal QA |
| `/about/editorial` | Reader | Editorial page | Same URL as the Editorial Standards destination. | Portal QA |
| `/about/dexa-international` | Reader with legacy link | 307 to `/about/editorial` | Preserve direct redirect to `/about/editorial`. | Portal QA |
| `/about/dexa-nigeria` | Reader with legacy link | 307 to `/about` | Preserve direct redirect to `/about`. | Portal QA |
| `/our-impact` | Reader | Our Purpose page | Redirect directly to `/about` after relevant content moves. | Portal QA |
| `/science-quality` | Reader | Science and quality page | Redirect directly to `/about/editorial` after relevant content moves. | Portal QA |
| `/contact` | Reader | Enquiry form. Its submission URL differs from the actual API mount plus handler path (F5). | Same page for tips, corrections, partnerships and feedback. Accept an article URL from a correction link. | Portal and API QA |
| `/privacy-notice` | Reader | Privacy page | Same URL, with reviewed policy copy. | Portal QA |
| `/cookie-notice` | Reader | Cookie page | Same URL, with reviewed policy copy. | Portal QA |
| `/terms-of-use` | Reader | Terms page | Same URL, with reviewed policy copy. | Portal QA |
| `/accessibility` | Reader | Accessibility page | Same URL, with reviewed policy copy. | Portal QA |
| `/nmd-access` | Professional or prospective applicant | Professional access information and sign-in links | Retired (owner approved #69): clear noindex retirement response, news/sign-in/support links only. Exclude from discovery and sitemap. | Accounts QA |
| `/robots.txt` | Crawler | Generated crawl instructions | Keep endpoint and keep account, staff and other private URLs out of search discovery. | Portal QA |
| `/sitemap.xml` | Crawler | Static public URLs and published news and product URLs | Include live news, active author profiles/topics and active sections. Apply B01 to products. Exclude search results, previews, drafts, withdrawals, retired routes, accounts and CMS. | Portal and catalog QA |
| `POST /api/revalidate` | Backend service | Secret-protected Next cache refresh | Same endpoint. Refresh affected news and catalog surfaces on changes, including sitemap and catalog visibility. | API QA |
| Unmatched public path | Reader | Not-found page | Keep a not-found response. | Portal QA |

## Account entry points

| Current URL | Audience | Current destination and response | Launch destination and response | Test owner |
| --- | --- | --- | --- | --- |
| `/auth/login` | Staff and existing account holders | Sign-in page. Success uses the session cookie and returns to a validated dashboard path or the CMS root. | Keep staff sign-in and return paths. Public signup by password or verified Google has a separate approval status and never grants staff permissions. | Accounts QA |
| `/auth/register` | Prospective account holder | 307 to `/auth/login?mode=register`, preserving the `next` parameter | Keep both signup entry points. New public identity has zero CMS grants and starts pending; only an administrator can approve after email verification. | Accounts QA |
| `/auth/verify-email` | Account holder with verification link | Token verification result and link to sign in | Preserve verification for supported accounts. Invalid or expired links show an actionable error. | Accounts QA |
| `/auth/forgot-password` | Account holder | Recovery request page. Email points to reset page. | Keep staff recovery entry and delivery. | Accounts QA |
| `/auth/reset-password` | Account holder with recovery link | Validate and redeem token. Success links to sign in. Invalid links show an error. | Keep the same staff flow, including invalid, expired and used links. | Accounts QA |
| `/auth/accept-invitation` | Invited staff | Validate invitation. Successful acceptance sets a session and opens the CMS. Invalid links show an error. | Preserve outstanding staff links, validation, acceptance and session behavior through cutover. | Accounts QA |

## NMDC CMS

All URLs below are on the portal origin under `/dashboard`. Protected routes send signed-out users through public sign-in with a dashboard return path. Signed-in users need the registered permissions for each page, including create or update grants for forms. “Blocked” for hidden catalog means the CMS shows an unavailable state on direct entry, including bookmarked URLs. The API independently blocks access.

| Current URL | Audience | Current destination and response | Launch destination and response | Test owner |
| --- | --- | --- | --- | --- |
| `/dashboard` | Account holder | First accessible sidebar route, or no-access view | Same entry behavior, considering only available modules. A hidden module cannot be the redirect destination. | CMS QA |
| `/dashboard/session` | Account holder with legacy handoff link | Client-side replace to `/dashboard`. Discards obsolete query session data. | Keep direct replacement and cookie-based session flow. | Accounts QA |
| `/dashboard/forbidden` | Signed-in user | Denial view with link to first available route, if any | Same behavior. | CMS QA |
| `/dashboard/no-access` | Signed-in user | No-access view with sign-out | Same behavior. | CMS QA |
| `/dashboard/overview` | Staff with dashboard grant | Operational overview | Newsroom overview for drafts, review queue and recent publications. | CMS QA |
| `/dashboard/news` | News staff | News list | Same URL, including newsroom workflow filters. | CMS QA |
| `/dashboard/news/create` | News authors | New story form | Same URL, with private draft creation. | CMS QA |
| `/dashboard/news/:id/edit` | News authors and editors | Existing story form | Same URL, with private revisions and approval of the exact version by an authorized human editor. AI-generated drafts are labeled and private. | CMS QA |
| `/dashboard/news-categories` | Section staff | News category list | Same CMS URL for section management. | CMS QA |
| `/dashboard/news-categories/create` | Section managers | Create category form | Same URL for section creation. | CMS QA |
| `/dashboard/news-categories/:id/edit` | Section managers | Edit category form | Same URL. Renames preserve public links. Reassign stories before retirement of an in-use section. | CMS QA |
| `/dashboard/products` | Catalog staff | Product list | Available with grants when enabled, blocked when hidden. | Catalog QA |
| `/dashboard/products/create` | Catalog staff | Create product form | General product form when enabled, blocked when hidden. | Catalog QA |
| `/dashboard/products/:id/edit` | Catalog staff | Edit product form | General product form when enabled, blocked when hidden. Preserve historical medicine data. | Catalog QA |
| `/dashboard/product-categories` | Catalog staff | Product category list | Available with grants when enabled, blocked when hidden. | Catalog QA |
| `/dashboard/product-categories/create` | Catalog staff | Create product category form | Available with grants when enabled, blocked when hidden. | Catalog QA |
| `/dashboard/product-categories/:id/edit` | Catalog staff | Edit product category form | Available with grants when enabled, blocked when hidden. | Catalog QA |
| `/dashboard/public-accounts` | Interactive CMS administrators | Review pending, approved, and rejected public signup requests; decision history records actor and time. | Public account approval only, no staff grants. | Accounts QA |
| `/dashboard/users` | Staff administrators | CMS staff list | Same URL. Disabled staff lose access. | Accounts QA |
| `/dashboard/users/create` | Staff administrators | Invite staff form | Same URL, with acceptance through `/auth/accept-invitation`. | Accounts QA |
| `/dashboard/users/:id/edit` | Staff administrators | Staff management form | Same URL. Preserve identities and staff onboarding through NMD retirement. | Accounts QA |
| `/dashboard/roles` | Role administrators | Role list | Same URL, with separate newsroom and catalog grants. | Accounts QA |
| `/dashboard/roles/create` | Role administrators | Create role form | Same URL. Publishing is an explicit grant. | Accounts QA |
| `/dashboard/roles/:id/edit` | Role administrators | Edit role form | Same URL. Publishing is an explicit grant. | Accounts QA |
| `/dashboard/nmd/overview` | Professional account holder | Professional overview | Retired: unregistered route, generic CMS not-found screen for signed-in users. | Accounts QA |
| `/dashboard/nmd/profile` | Professional account holder | Professional profile | Retired: unregistered route, generic CMS not-found screen for signed-in users. | Accounts QA |
| `/dashboard/nmd-requests` | NMD reviewer | Review queue | Retired: unregistered route, generic CMS not-found screen for signed-in users. | Accounts QA |
| `/dashboard/nmd-requests/:id` | NMD reviewer | Review detail | Retired: unregistered route, generic CMS not-found screen for signed-in users. | Accounts QA |
| — | CMS administrator | No Show products settings page | Administrator settings page available in both states. Route to be assigned in [#62](https://github.com/alyeaaah/nmd-monorepo/issues/62). | Catalog QA |
| Unmatched `/dashboard/*` | Account holder | CMS not-found view after session check | Keep the not-found view and a path back to an available module. | CMS QA |

## Versioned API mounts

Routes in this table start with `/api/v1`. For mounted groups the path names the router prefix. Child endpoints are listed where cutover affects a specific contract. Authenticated groups require the applicable permission for each operation.

| Current path | Audience | Current destination and response | Launch destination and response | Test owner |
| --- | --- | --- | --- | --- |
| `/auth` | Account holders and invitees | Sign-in, session, logout, registration, verification, recovery, Google auth and staff invitation endpoints | Keep staff authentication, invitation validation and acceptance, and password recovery contracts. Both public enrollment paths require separate approval; pending/rejected sessions expose status only. | Accounts QA |
| `/auth/public-account` | Approved and verified public account | Private own-account details | 403 for pending, rejected or unreviewed identities; 401 for missing session. | Accounts QA |
| `/admin/public-accounts` | Interactive administrators | Signup review queue and terminal approve/reject decision | Actor/time audit, verified approval, idempotency and no staff grants. | Accounts QA |
| `/permissions` | Authorized staff | Permission catalog | Keep mount with newsroom grants. | Accounts QA |
| `/roles` | Role administrators | Role management | Keep mount with separate publishing and catalog grants. | Accounts QA |
| `/users` | Staff administrators | Staff management | Keep staff and invitation operations. | Accounts QA |
| `/admin/staff` | Staff administrators | Alias for user operations with an additional hard-delete handler | Preserve staff access and required account-disable behavior. | Accounts QA |
| `/admin/news` | News staff | Draft and publication operations | Keep mount. Enforce review, revision and publishing grants. | API QA |
| `/admin/news/categories` | Section staff | News category operations | Keep mount for sections and protect in-use categories. | API QA |
| `/admin/products` | Catalog staff | Product management | Permission checks and general product validation when enabled. Reject all reads and writes when hidden. | Catalog QA |
| `/admin/product-categories` | Catalog staff | Product category management | Permission checks when enabled. Reject all reads and writes when hidden. | Catalog QA |
| `/admin/dosage-forms` | Catalog staff | Medicine dosage form operations | Retire from the general catalog workflow in both states. Preserve historical data and verify dependencies before removing the API. | Catalog QA |
| `/admin/media` | Staff with upload permissions | Direct upload signing and finalizing, plus legacy upload. News uses the independent news-image kind and news.upload grant. | Keep editorial uploads available in both catalog states; gate product media with the catalog in the planned shared setting. | API and catalog QA |
| `/admin/nmd-requests` | NMD reviewers | Professional review operations | Retired: unmounted; direct calls return 404 without profile/queue data. | Accounts QA |
| `/nmd/profile` | Professional account holder | Professional profile operations | Retired: unmounted; direct calls return 404 without profile/queue data. | Accounts QA |
| `/public/news` | Anonymous reader or portal | Listing, slug lookup and numeric detail | Keep public listing and both lookup forms for live news only. | API QA |
| `/public/news-categories` | Anonymous reader or portal | News category listing | Keep mount and support active sections. | API QA |
| `GET /public/products` | Anonymous reader or portal | Catalog listing | Eligible records only when enabled. Reject when hidden. | Catalog QA |
| `GET /public/products/latest` | Anonymous reader or portal | Latest product or 404 | Eligible product only when enabled. Reject when hidden. | Catalog QA |
| `GET /public/products/:id` | Anonymous reader or portal | Product detail or 404 | Eligible product only when enabled. Reject when hidden. | Catalog QA |
| `GET /public/product-categories` | Anonymous reader or portal | Product categories | Catalog categories when enabled. Reject when hidden. | Catalog QA |
| `GET/POST /internal/contact-delivery/run` | Authorized scheduler | Protected one-delivery worker; no PII in response | Owner-approved scheduler activation required; bounded retries and unknown-outcome review. | API QA |
| `GET /admin/contact-delivery, GET /admin/contact-delivery/:id`, `POST /admin/contact-delivery/:id/reconcile` | Interactive administrators | Delivery status and explicit audited recovery | No personal content, no automatic ambiguous retry. | API QA |
| `POST /public/contact` | Reader | Stores one valid submission, returns 201. Optional article URL must be on the configured public origin. | Returns 201 after submission and unique outbox commit together; no promise of email arrival. No callers use the retired doubled path. | API QA |
| `GET /open/products` | Authenticated integration with `products.view` | Existing [feed contract](open-product-list.md) | Preserve authentication and contract during transition. Agree on migration or shutdown before rollout. The feed must never bypass the hidden state at cutover. | Integration QA |
| — | Portal, CMS and authorized administrator | No shared visibility API | Read visibility for the portal and CMS. Restrict updates to CMS admins. Keep available when the catalog is hidden. Route to be assigned in [#62](https://github.com/alyeaaah/nmd-monorepo/issues/62). | Catalog QA |

## Catalog acceptance against B01–B07

The proposed initial state is off, pending product-owner confirmation. A visibility read failure behaves as off and news remains available. When enabled, the public product list, detail, and category filters use fresh bounded upstream requests (no persistent product response cache) so a failed cache refresh cannot resurrect an ineligible product. News remains tagged and cached. Public catalog surfaces include both internal and external reviewed source records; catalog eligibility, active state, publication and category status determine visibility. Catalog and home links use document navigation; restored catalog/home history entries refresh the SSR snapshot. Already-open documents are not a security boundary; the API and every new SSR request enforce the current switch. API response details for a hidden catalog belong to [#64](https://github.com/alyeaaah/nmd-monorepo/issues/64). Test with synthetic eligible, draft, inactive and historical medicine records, and use bookmarked URLs and warmed caches.

| PRD row | Show products on | Show products off | Test owner |
| --- | --- | --- | --- |
| B01 Public catalog | Desktop and mobile navigation, footer, homepage cards below news, catalog listing, filters, detail and XML include only eligible catalog content where applicable. | No links, cards, filters or catalog fetches. Listing and direct detail return 404. XML has no product URLs. Warmed surfaces disclose no catalog data. | Portal and catalog QA |
| B02 CMS products | Staff see permitted lists, forms and actions. A catalog editor can draft, publish and deactivate eligible general products. | Hide the module. Block direct list, create and edit access. Restore the same IDs, states, images and grants on re-enable. | CMS QA |
| B03 Product categories | Authorized staff manage product categories independently of news sections. The public catalog can filter by product category. | Hide and block category routes and requests. Preserve categories and assignments. News sections still work. | CMS and catalog QA |
| B04 Dosage forms | General product forms and pages work without dosage forms. Historical form data remains preserved. | No product UI or catalog operations. Historical forms and associations remain preserved. | Catalog QA |
| B05 Medicine fields | General validation permits publication using general fields. No automatic reclassification or exposure of medicine records, or use of clinical fields in the general catalog. | No catalog reads or writes. Historical fields, images and associations survive the toggle. | Catalog QA |
| B06 Catalog APIs | Public list, latest, detail and category reads expose eligible content. Admin operations enforce the relevant grants, including product media. | Reject direct reads and mutations before accessing records. Keep settings, authentication and editorial uploads available. Verify old cached responses cannot expose products. | API and catalog QA |
| B07 Authenticated feed | At cutover, verify the agreed migration or retirement and retain required authentication and permission checks. | At cutover, direct requests cannot expose hidden products, including for an authenticated former consumer. | Integration QA |

## Cutover decisions and verification

- **NMD retirement.** Owner approved professional retirement only, and retaining public signup with human administrator approval (Dec 31). #69 removes NMD routes and active grants; #70 implements pending/approved/rejected account review for password/Google signup. Preserve historical identities, profiles, invitations and role links. Staff invite, login, recovery and disable behavior remain separate.
- **Authenticated feed.** The integration owner must identify consumers and agree on migration or shutdown in [#64](https://github.com/alyeaaah/nmd-monorepo/issues/64). Preserve the existing authenticated contract until the transition is agreed. This is a release dependency for the off state.
- **Catalog default.** Confirm the proposed initial off state after reviewing catalog records. The end-to-end toggle and cache rehearsal is tracked in [#67](https://github.com/alyeaaah/nmd-monorepo/issues/67).
- **Redirect checks.** Start from each old URL on the portal origin. Assert a direct hop for About and Editorial Standards redirects and a terminal content page. The `/auth/register` redirect ends at the login page for a signed-out visitor while registration is available. Check `next` preservation, session handoff and invalid or expired account links. Verify that auth and permission fallbacks have a usable terminal screen. Open `/news?categoryId=1&page=2` and verify filters and pagination once the launch fixes are in place.

### S07-01 route implementation
- `/our-impact` and `/science-quality` send a direct permanent (308) redirect to `/about` and `/about/editorial`; the two existing About aliases retain their direct 307 redirects. The destination incorporates the relevant old copy. Only approved destinations appear in links and the XML route list.
- At S07-01 the NMD decision was still pending. Superseded by #69 owner approval: professional routes retire; public registration remains, with approval handled in #70. Staff authentication/recovery/invitation paths remain.
- The persisted administrator **Show products** setting defaults off. The site resolves it through a fresh read-only API request, hides catalog on failure, and leaves news available. The local mock API accepts `NEXT_PUBLIC_TEST_SHOW_PRODUCTS=1` solely as synthetic fixture input, not a site override. #64 remains responsible for direct catalog API enforcement; #67 validates the integrated change.

### S03-04 sitemap capacity and crawler contract

- `/sitemap.xml` is a single canonical URL set for the approved static routes,
  active sections, active author profiles/topics, approved live news and eligible products only when the
  catalog is enabled. No search/preview/account/dashboard/redirect URLs. The
  canonical origin is the same configured origin as article sharing and SEO.
  Numeric-only or malformed legacy slugs fall back to the owning story ID;
  all valid nonnumeric slugs use the single article path builder. Duplicate canonical URLs are
  deduplicated and counted in a structured warning.
- The reader sitemap reads complete 100-row pages using the API's stable
  ordering (published time/created time/ID for news, published time/created
  time/ID for products, name/ID for sections, stable slug for authors and topics). Its explicit safety limit is
  **10,000 rows per existing collection**, 5,000 for topics (up to 100 requests, batches of four); the five
  collections combined stay below 45,000 URLs plus static pages. Each URL is
  bounded to 1,024 bytes, leaving ample room below 50 MiB and 50,000 URLs.
  At 8,000 existing entries or 4,000 topics, log `sitemap.capacity_near` with count.
  Above its collection limit, log `sitemap.capacity_exceeded` with actual count and cap,
  omit only that oversized collection (don't silently return an incomplete
  first 5,000); healthy collections remain available. Pagination consistency
  errors or API failures log `sitemap.collection_unavailable` and omit only
  the failing collection. A subsequent tagged cache refresh retries. These
  guards are for operations, not normal pagination. Next 14's static
  metadata XML can persist after tag/path invalidation. The sitemap therefore
  assembles XML on request from news-tagged API fetches (one-hour cache)
  and fresh product, author and topic queries. Warm requests reuse news responses only;
  publication revalidation changes the XML without a fresh deployment.
- **Scale plan:** monitor the structured warnings in deployment logs. Before
  any existing collection reaches 8,000 (or topics reach 4,000), implement an XML index at the same
  `/sitemap.xml` endpoint, with one static child and stable paginated news,
  sections, authors, topics and (if enabled) product child files, <=10,000 URLs each.
  Verify each indexed child in the actual production build, bounded requests,
  no duplicate/omitted boundary rows and partial failure isolation. Use a
  stable cursor/snapshot rather than request-time shifting offsets for
  collections that grow during generation. Preserve the robots pointer.
- Robots excludes API/CMS paths from discovery; account pages and query-based
  search/preview responses independently send noindex via metadata or
  `X-Robots-Tag`. The CMS upstream also emits its own noindex HTTP header
  and HTML meta (the public-site external rewrite may not preserve its own
  added headers). A Vercel preview deployment itself is also noindex.
  Robots is not an access control; the API and CMS enforce visibility.

Implementation references include the [Next page tree](../apps/public-site/src/app), [portal rewrites](../apps/public-site/next.config.js), [XML sitemap generator](../apps/public-site/src/app/sitemap.ts), [dashboard route registry](../apps/internal-dashboard/src/routes/dashboardRouteRegistry.ts), [dashboard utility routes](../apps/internal-dashboard/src/App.tsx) and [versioned API mounts](../apps/backend-api/src/modules/v1/routes.ts).


### S03-06 numeric article identities (#45)

- Numeric segments always denote an existing numeric story ID (leading zeros
  are accepted as aliases of that ID). A missing ID is not a slug lookup.
  IDs outside the PostgreSQL bigint range return a not-found page without
  querying the backend; the direct numeric API rejects an invalid ID.
- New numeric-only title or explicit slug candidates are prefixed with
  `article-` before uniqueness checks, then receive bounded suffixes if needed.
  Cards, article/related links, canonical metadata, share and correction URLs,
  and XML use the same builder: a valid nonnumeric slug or the story's own ID.
- Before a populated database migration, execute the read-only
  `apps/backend-api/scripts/news-numeric-slug-preview.sql` on an authorized
  disposable copy (or approved environment) and export the ID, old/proposed
  slug, numeric ID owner and collision IDs. Review collisions (including
  truncation collisions), approve the exact mapping, and record it in the
  release checklist. If a collision exists, stop: the migration fails before
  any write. Resolve collisions through a separately reviewed mapping, not
  a guessed suffix. The new empty production database should have no rows.
- The additive migration rewrites only eligible undeleted numeric slugs and
  installs a guard against their reintroduction. It does not change IDs,
  publication dates, revisions or lead references; rerunning is a no-op.
  Deleted history remains intact. No redirect is safe for a prior numeric
  slug: `/news/2026` must continue to mean ID 2026 or return 404. The
  migrated story can be reached by its new slug or actual ID. Revalidate
  news-tagged caches after an approved deployment; do not reuse old XML.
