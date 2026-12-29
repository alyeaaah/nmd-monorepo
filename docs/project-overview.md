# NMDC Feed news portal and NMDC CMS

The public portal is where readers find NMDC Feed’s news, health updates, and product information. The content management system (CMS) is where staff prepare and publish the articles and catalog entries that readers see. Editors can change a headline, replace a thumbnail, or publish a new article through the dashboard without deploying the website.

## How an article reaches a reader

1. An editor opens **News & Insight** in the dashboard and saves a draft. The team can return to it while the story and artwork are being prepared.
2. When the article is ready, an authorized editor publishes it with a title, category, author, thumbnail, and body.
3. The API saves the publication state and requests a refresh of cached news on the public site. Readers can discover the article at `/news`, filter by category, or open the article’s own URL.

The product catalog follows a similar publishing workflow. It has its own categories, product images, and dosage forms. Editorial and policy pages, such as Editorial Standards and the Privacy Notice, live in the public site’s source code.

## Who uses it

| Audience | Main task |
| --- | --- |
| Public reader | Find an article or product, learn about the portal, or send a contact enquiry. |
| Content editor | Prepare, categorize, publish, and maintain news or products within their assigned permissions. |
| CMS administrator | Invite staff and manage roles and permissions. |
| Healthcare professional | Register, sign in, submit an NMD professional profile for verification, and check its status. |
| NMD reviewer | Review professional access requests and record a verification decision. |

## Where the code lives

| Location | Responsibility |
| --- | --- |
| [Public site](../apps/public-site) | Next.js pages, public content queries, search metadata, and the XML sitemap. |
| [Internal dashboard](../apps/internal-dashboard) | React and Vite application for editorial work, administration, and NMD profiles. |
| [Backend API](../apps/backend-api) | Express routes for public reads, authenticated edits, media uploads, and account operations. Prisma manages the PostgreSQL data model. |
| [Shared schemas](../packages/shared-schema) | Request and response contracts used by the API and its clients. |
| [Shared UI](../packages/ui) | Reusable components and theme shared by the two frontends. |

For product scope and acceptance criteria, see the [PRD](prd.md). For page URLs and access boundaries, see the [sitemap](sitemap.md). Development setup is in the [repository README](../README.md).
