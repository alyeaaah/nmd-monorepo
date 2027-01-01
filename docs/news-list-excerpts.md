# Bounded news list excerpts

News lists return `excerpt` rather than the full rich-text `content`. The shared contract caps excerpts at 320 UTF-16 code units without splitting a surrogate pair. The API prefers the revision's visible, sanitized description; when absent it derives plain text from decoded and sanitized body HTML. Whitespace and control characters are normalized. Empty draft text is valid.

| Consumer | Contract |
| --- | --- |
| Public news archive, category lists, search, latest news and related news | Bounded excerpt from the approved revision only |
| Staff news list and overview | Bounded excerpt from the working revision; private to authorized staff |
| Public article detail, explicit homepage lead detail | Existing full approved content; cards bound the displayed lead excerpt |
| Staff edit and revision detail | Existing full content and authorization |

Public search remains based on approved title and existing summary metadata; it does not scan article bodies. Filtering, sorting, pagination and totals remain unchanged. No full news records or bodies are logged on list routes. List queries do not select body columns; the detail and offline backfill paths still can.

## Fresh database and synthetic upgrade checks

The additive migration creates nullable `news_revisions.excerpt varchar(320)`; null marks a revision pending backfill. New revision writes calculate the excerpt. For existing revisions the list temporarily uses the description alone (or an empty/neutral card fallback), rather than loading a body on demand.

In the backend workspace, with the development/disposable database configured:

```sh
pnpm --filter backend-api prisma:migrate:deploy
pnpm --filter backend-api news:backfill-excerpts
pnpm --filter backend-api news:backfill-excerpts --apply
pnpm --filter backend-api news:backfill-excerpts --check
```

The default is a count-only dry run. Apply writes only the excerpt, compare-and-setting the unchanged source text in bounded batches. It does not modify the article/revision's content, author, reviewed status, visibility, or timestamps. It is repeatable; `--check` exits nonzero if null excerpts remain. Pause old writers during coordinated migration/backfill, recheck remaining=0, and update the API and reader/dashboard together because the list response no longer contains `content`. Do not run against live databases without separate approval. NMDC launch uses a fresh database, not migrated legacy users. A populated-prefix rehearsal is synthetic only.

Tests: `tests/news-excerpts.integration.test.ts` exercises bounds, sanitization, old no-description rows, privacy, and actual list queries with body-column SELECT denied. `tests/news-excerpt-migration.mjs prepare` creates synthetic rows on the previous migration prefix, and `verify` validates the normal additive migration and repeatable CLI; run only on a disposable database. Public fixture mode `EXCERPT_FIXTURE=1` plus `navigation-browser-smoke.mjs --verify-excerpts-only` exercises actual rendered list/detail cards.
