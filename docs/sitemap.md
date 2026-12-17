# Portal and CMS sitemap

Paths below are relative to the origin serving each application. The dashboard uses the `/dashboard` base path. A segment beginning with `:` represents a value from a record, such as an article slug or product ID.

## Public portal

| Section | URL | Destination |
| --- | --- | --- |
| Home | `/` | Entry point to news, products, and company information |
| News & Insights | `/news` | Article listing with keyword, category, and page controls |
| ↳ Article | `/news/:slug` | Published story. Links use the article ID when a slug is unavailable. |
| Products | `/products` | Product catalog |
| ↳ Product | `/products/:id` | Published product details |
| About | `/about/dexa-nigeria`, `/about/dexa-international` | Nigeria and international company pages |
| Science & Quality | `/science-quality` | Science and quality information |
| Our Impact | `/our-impact` | Company impact |
| Contact | `/contact` | Contact information and enquiry form |
| NMD Access | `/nmd-access` | Professional access information and sign-in entry |
| Policies | `/privacy-notice`, `/cookie-notice`, `/terms-of-use`, `/accessibility` | Privacy, cookies, terms, and accessibility |

## Account pages on the public site

| Task | URL |
| --- | --- |
| Sign in | `/auth/login` |
| Register | `/auth/register` redirects to `/auth/login?mode=register` |
| Verify an email address | `/auth/verify-email` |
| Recover an account | `/auth/forgot-password` → `/auth/reset-password` |
| Accept a staff invitation | `/auth/accept-invitation` |

## Dashboard

Every path in this table starts at `/dashboard`. For example, the CMS article list is `/dashboard/news`. The dashboard checks the session and the permissions required by each page.

| Area | Landing page | Child pages |
| --- | --- | --- |
| Staff overview | `/overview` | Operational dashboard |
| News & Insights | `/news` | `/news/create`, `/news/:id/edit` |
| News categories | `/news-categories` | `/news-categories/create`, `/news-categories/:id/edit` |
| Products | `/products` | `/products/create`, `/products/:id/edit` |
| Product categories | `/product-categories` | `/product-categories/create`, `/product-categories/:id/edit` |
| CMS staff | `/users` | `/users/create`, `/users/:id/edit` |
| Roles | `/roles` | `/roles/create`, `/roles/:id/edit` |
| NMD review queue | `/nmd-requests` | `/nmd-requests/:id` |
| Professional account | `/nmd/overview` | `/nmd/profile` |

The dashboard root selects the first accessible page. Supporting routes handle session handoff (`/dashboard/session`), denied access (`/dashboard/forbidden`), and accounts without an available module (`/dashboard/no-access`).

## Search-engine sitemap

The public site generates `/sitemap.xml` from its static public pages and published news and product records. News uses an article slug or ID. Products use an ID. The generator fetches up to 50 pages of 100 records per collection. If a collection cannot be fetched, the static URLs and any successfully fetched collection are still returned.

Maintain this document alongside the [public page tree](../apps/public-site/src/app), [XML sitemap generator](../apps/public-site/src/app/sitemap.ts), [dashboard route registry](../apps/internal-dashboard/src/routes/dashboardRouteRegistry.ts), and [dashboard utility routes](../apps/internal-dashboard/src/App.tsx).
