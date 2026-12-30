# NMDC Feed news portal and NMDC CMS

NMDC Feed is the public portal for news, health coverage, analysis and visual stories. NMDC CMS is the staff application for editorial work, administration and catalog management. The [route map](sitemap.md) records current behavior, launch destinations and cutover decisions.

## Current behavior

Readers browse news at `/news`, filter by category and open a published article by slug or numeric ID. CMS staff prepare and publish stories through News & Insights. Publication writes request a refresh of cached news. The public site also shows a product catalog. The CMS has product and category tools, including medicine-specific fields. Professional registration, profiles and NMD verification are still available. Staff invitation, sign-in and recovery use the portal's account pages, and authenticated staff open the CMS under `/dashboard`.

## Launch target

Readers can browse and share stories anonymously. The homepage leads with news. Active news categories get `/section/:slug` pages, and existing `/news?categoryId=…` links and article URLs still work. The portal keeps About, Editorial Standards, contact and policy pages.

Reporters draft and preview privately. An authorized human publishing editor approves the exact revision. AI-generated drafts are labeled and stay private until human approval. Corrections are reviewed while the prior version stays live. Staff invitations, sign-in, recovery and permissions continue through cutover.

A CMS administrator controls the optional general product catalog through **Show products**. When enabled, readers can browse eligible general products and permitted staff can manage products and categories. When hidden, public product pages return 404, the CMS and APIs block catalog access, and stored records and permissions are preserved. News stays available in either state. The proposed initial state is off, pending confirmation. NMD retirement and the authenticated product feed transition remain separate decisions.

## Where the code lives

| Location | Responsibility |
| --- | --- |
| [Public site](../apps/public-site) | Next.js pages, public content queries, search metadata and XML sitemap. |
| [Internal dashboard](../apps/internal-dashboard) | React and Vite application for editorial work, administration and NMD profiles. |
| [Backend API](../apps/backend-api) | Express routes for public reads, authenticated edits, media uploads and account operations. Prisma manages the PostgreSQL data model. |
| [Shared schemas](../packages/shared-schema) | Request and response contracts used by the API and its clients. |
| [Shared UI](../packages/ui) | Reusable components and theme shared by the two frontends. |

See the [PRD](prd.md) for requirements and the [repository README](../README.md) for development setup.
