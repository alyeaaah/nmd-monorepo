# Product requirements — NMDC Feed news portal and NMDC CMS

**Scope:** Current product baseline. The acceptance criteria below describe expected behavior. The measures at the end are proposals for evaluating it.

## Problem and goals

A reader following a health update needs a public article they can find again and share by URL. The editorial team needs to prepare incomplete work privately, control when it becomes public, and correct it after publication. The primary goal is to make that workflow dependable from the CMS draft through to the public article.

The same portal also needs to let visitors browse published products, send enquiries, and apply for NMD professional access. Journals, community Spaces and posts, and the AI assistant are outside the current scope.

## Requirements and acceptance criteria

| Area | User requirement | Acceptance criterion |
| --- | --- | --- |
| Article drafting | An editor can save a story before all publication details are available. | A titled draft can be reopened in the CMS. A public reader cannot retrieve the draft through the news list or detail page. |
| Article publication | An authorized editor can publish an article when it is ready. | Publication requires a title, category, author, thumbnail, and body. Missing required fields block publication and leave the article available for editing. |
| Corrections | An editor can update a published story without recreating it. | After saving a correction and refreshing the public content cache, readers see the revised text on the article page. |
| News discovery | A visitor can find a story by keyword or category and open it without an account. | Search and category selections carry through pagination. Opening a result displays the corresponding published article at its public URL. |
| Product catalog | A catalog editor can manage product details, images, and categories independently of news. | A published product appears in the public catalog and has a detail page. Draft products stay private. |
| Staff access | An administrator can invite staff and assign editorial responsibilities by role. | Staff can access the modules their permissions allow. The API rejects a write when the caller lacks the required permission, including when called directly. |
| NMD verification | A professional can submit details and follow the review outcome. | A submitted request enters the review queue. An authorized reviewer can verify it or reject it with a reason. The professional can see the resulting status. |
| Enquiries | A visitor can contact NMDC Feed without CMS access. | A valid submission receives confirmation. Invalid input identifies what the visitor needs to correct. |

## Publication and discovery constraints

- Public lists, detail pages, and search-engine entries must respect the same publication boundary. A draft URL must not disclose the article body.
- Publishing and editing should refresh the relevant public content cache. News and products have separate cache tags so publishing an article can refresh news independently.
- News pages should have descriptive titles and canonical URLs. The public XML sitemap should include discoverable article and product detail URLs. Account and dashboard pages belong outside it.

## Proposed success measures

| Question | Measure |
| --- | --- |
| Can editors publish reliably? | Share of publication attempts that succeed, grouped by validation failure or service error. |
| How quickly does a correction reach readers? | Elapsed time from a successful CMS save to the updated text appearing on the public article URL. |
| Can readers find coverage? | Share of news searches returning zero results, alongside the share of searches followed by an article open. |

Use the [sitemap](sitemap.md) to locate each workflow. The [news contract](../packages/shared-schema/src/v1/news.ts) defines publication fields, and the [permission catalog](../packages/shared-schema/src/v1/permissions.ts) defines assignable actions.
