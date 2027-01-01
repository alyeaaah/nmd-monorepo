# Approved-news full-text search (#85)

## Behavior and data model

Public news search keeps the existing query, category filter, page size, and
sort options. The text query now uses PostgreSQL full-text matching of all
lexical terms (AND), not the previous partial-substring title/summary matching.
Punctuation is interpreted as text separators; punctuation-only input returns
no matches. There is no Boolean query language or exact-phrase operator in
this first implementation. The public search interface limits search pages
to 10,000 (90,000 cards at the existing nine-per-page size); refine overly
broad queries. The original 128-character query and 100-row API bounds remain.

The indexed source is the *current approved live revision*: headline,
summary, and decoded sanitized markup's visible body text. PostgreSQL's
`simple` configuration is deliberate for Indonesian-first multilingual
coverage: no English stemming or locale-specific dictionary requirement.
Unicode NFKD accent folding covers, for example, café/cafe. The SQL derives
the same vector for the migration backfill and later releases; canonical
URL-encoded HTML is decoded, raw and malformed encodings are preserved,
markup/attributes removed, and common/numeric entities handled. The body
projection is bounded to its first 100,000 visible characters to keep GIN
entries and release transactions bounded. Very long articles beyond this
limit can need a future expanded/chunked index.

Migration 57 creates private `news_public_search`: one vector per story with
exact composite revision FK, GIN index, and invoker-security synchronization
trigger. It backfills only existing approved live stories without updating any
article or user row. Release, correction, republication, and withdrawal/soft
deletion update or remove that projection in the same transaction as the live
pointer. Draft writes cannot add a document. The query independently joins
the *current* pointer and approved/published state in a repeatable-read
snapshot, then fetches only the existing bounded list DTO in stable sort
order. No raw body/document column or draft is returned. Search is no-store
at both the API and Next reader after publication/withdrawal; no external
indexing service, provider, or extra bill.

RLS denies Data API roles. The private application role can read the vector
and mutate only the projection (INSERT explicit columns, UPDATE version/vector,
DELETE). Helper functions are invoker-security with PUBLIC/anon/authenticated
EXECUTE revoked. No credentials or user data enter migration/test evidence.

## Verification and rollout

Prior exact 56-prefix -> 57 migration was rehearsed against a disposable clone,
including an existing URL-encoded article whose body contains a numeric
accent entity and a private draft. Before approval use the normal release
backup, migration-prefix and runtime role preflight, verify ACL/approved
pointer parity with `test:smoke`, and run a fresh search and withdrawal smoke.
Read [local evidence](fixtures/issue-85/README.md). Current staging and
production are unchanged.

For a representative isolated 5,000-story fixture, actual plan comparison is
in [query-plan.json](fixtures/issue-85/query-plan.json). After local bulk
fixture VACUUM/ANALYZE, selective search used the GIN bitmap index, 7 matches,
65 buffer hits/reads and 0.117 ms vs the forced sequential diagnostic plan,
909 buffers and 4.545 ms. Those values are local measurements, not a
production SLA; fresh small tables or broad terms may legitimately scan.
GIN build follows the migration backfill to avoid a large initial pending
list. Avoid forcing planner switches in production.

Rollback the application image first if needed: the prior title/summary API
continues to work with the additive projection and synchronization trigger.
Do not rewrite applied migration history. A later approved migration could
remove the trigger, projection/index, and helper functions in that order;
that is separate from application rollback. No live deletion is necessary.

Implementation reference: [PostgreSQL 17 text-search indexing](https://www.postgresql.org/docs/17/textsearch-tables.html)
and [text-query conversion](https://www.postgresql.org/docs/17/textsearch-controls.html).
