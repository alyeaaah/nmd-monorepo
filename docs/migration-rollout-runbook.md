# Database migration and rollout runbook

Issue #3 prepares a fresh NMDC Feed database. Use a **new empty database**, separate from the boilerplate environment. The permission SQL repair changes historical file checksums for this bootstrap path. Existing deployments and snapshots of them must use their original migration history until a maintainer has reconciled it. A successful ledger entry with different SQL bytes requires review of that exact applied variant and a separate recovery or forward migration decision. A passing `migrate deploy` alone is insufficient evidence of checksum compatibility.

## Original migration history

The original files are preserved at [main before the repair](https://github.com/alyeaaah/nmd-monorepo/tree/b3a6114fdb3aeffad5821f19974a78a07ddf39fb/apps/backend-api/prisma/migrations). The SHA-256 values below are over the original SQL bytes.

| Migration | Original SHA-256 | Proposed correction |
| --- | --- | --- |
| `20261020010000_split_nmd_dashboard_permissions` | `8f90db67d4a003e7d3e1399c06e232c403b7ea28c8c79c1a85d6c2b27a7384c6` | Remove the incomplete duplicate INSERT and the stray comma in the legacy user VALUES list. |
| `20261020020000_ensure_nmd_access_default_role` | `6cf8d422c01f8026d6b5eb47827cfde93baa06ea183792c7896f5463edf2704c` | Remove the trailing comma in the permission IN list. |
| `20261020030000_limit_nmd_access_permissions` | `0fc1f600d17e7b70d70a79d2179ff994e56634c1c88b02edd68d0fd6911bc38a` | Remove the trailing comma in the permission NOT IN list. |

Tracked history records the incomplete INSERT failing with PostgreSQL `42601` and Prisma `P3018`. Retrying the old database returns `P3009`. See [issue #3](https://github.com/alyeaaah/nmd-monorepo/issues/3#scratch-reproduction-and-maintainer-decision) for the redacted evidence.

## Disposable PostgreSQL rehearsal

Use Node 24 and pnpm 9.9.0. Start an isolated local PostgreSQL instance and pre-create a fresh disposable database on loopback. Set both connection variables to that local database. `DIRECT_URL` is a direct or session connection for DDL. `DATABASE_URL` normally points at the least-privileged application role at runtime. Configure a separate runtime role for a deployment and rehearse its RLS access before promotion.

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm --filter @repo/shared-schema build
pnpm --filter backend-api prisma:validate
pnpm --filter backend-api prisma:generate
pnpm type-check
pnpm --filter backend-api prisma:preflight
pnpm --filter backend-api prisma:migrate:deploy
pnpm --filter backend-api news:backfill-excerpts --apply
pnpm --filter backend-api news:backfill-excerpts --check
pnpm --filter backend-api prisma:seed
pnpm --filter backend-api prisma:preflight --require-migrated
pnpm --filter backend-api prisma:migrate:deploy
```

The first preflight verifies that `public` is empty of application relations, standalone types and routines. Extension routines and types are outside that emptiness check. Post-migration preflight verifies 16 tables, seven sequences, the product category FK, and the complete migration ledger and file checksums. An unexpected object in the relation inventory or an incomplete or mismatched ledger stops the run. This is a check of the public relation inventory, migration provenance and one FK. It does not replace full schema or RLS verification. After seed, expect `admin` and `superadmin` to have all current grants and `nmd_access` to have only the three current NMD permissions. The second deploy should report no pending migrations.

The fresh-only consolidation omits eleven migrations whose schema and data changes affected only retired safety and premium content objects. The final cleanup retains its permission deletions because earlier RBAC migrations still introduce some retired grants. The temporary NMD profile table and its empty-source backfill are also omitted. The surviving user profile DDL, SQL security migrations and indexes are retained.

Use the [repaired 39-migration reference](https://github.com/alyeaaah/nmd-monorepo/tree/6a949b53ff206b8bb8be80316eeb07d3decc155a/apps/backend-api/prisma/migrations) for catalog comparison on disposable databases. The current ledger is intentionally incompatible with the old chain. Rehearse fresh bootstrap and confirm preflight rejects a populated reference ledger; do not rehearse upgrading an old application database into this fresh-only history.

If the disposable empty path fails, keep logs and retry using a new empty database after correcting the cause. For the populated scratch path, preserve the pre-repair checkpoint and restore into another disposable database. Recheck its ledger and fixture assignments before attempting the repair again. Never edit a ledger checksum to suppress a mismatch. A real restore requires approved private backup and restore procedures.

## Workflow review gate

The checked-in workflow currently runs a schema-only job on pull requests. That job installs dependencies, builds the shared schema, validates and generates Prisma Client, then type-checks the backend. It currently pins Node 20, behind the repository's Node 24 runtime. It does not run a database preflight on PRs.

The database job runs on pushes to `develop` or an explicit staging/production dispatch. It currently takes a backup first, then runs database preflight, migrate deploy, and the smoke command. It has no seed step and always attempts to upload the backup directory as a GitHub Actions artifact. The current smoke script expects a legacy `space_memberships` table absent from the tracked migration chain. Local inspection also found `dosage_forms` without RLS. These are rollout blockers.

Before any workflow targets a real database, #4 and #24 must verify the Node 24 job and an isolated bootstrap with the actual runtime role, resolve the smoke expectations and Data API policy, and define the seed step. For a fresh target, verify emptiness before deciding whether the schema-only checkpoint is needed. For a populated target, require a reviewed pre-migration backup in private encrypted storage with restricted access and a restore rehearsal into a separate database. Remove the public-repository artifact upload for any real database dump. Keep the migration job separate from PR validation and application promotion gated on the real preflight, migration, seed where applicable, and smoke results.

Keep connection URLs in environment secrets for authorized deployment jobs. Never print credentials or include real data, backups or connection strings in public evidence. Application rollback for future schema releases should use expand, backfill and contract steps so the previous application can still use the expanded schema.

## General catalog eligibility — S06-01 (#57)

### Decision and inventory

NMDC's target is a **new empty database and new users**, not an import of an
older Dexa/clinical database. There are no verified live inventory counts;
do not treat the synthetic rehearsal below as production data. The current
consolidated history is fresh-target-only. Rehearse the #57 additive migration
against a disposable database already on the exact current 39-migration
prefix, never against a database on the historical incompatible ledger.

The current product type `internal | external` is not a clinical/general
classification; the original type migration defaulted historical products to
`internal`. Preserve the type, raw indication/composition/package/flavour/ATC
fields, dosage JSON and dosage-form FK, warning rows, image IDs/provider keys,
category IDs, publication status, timestamps and soft-delete state. Never
copy medicine text into a general description or infer approval from a
historical publication.

Use [catalog-eligibility-inventory.sql](../apps/backend-api/scripts/catalog-eligibility-inventory.sql)
on an explicitly authorized source only, using a least-privileged read-only
connection. It is valid both immediately before and after #57, and returns one
aggregate JSON object: total, eligible/visible, general-description presence,
clinical-field presence counts, reference counts for categories/forms/images/
warnings, and grouped counts by product type, publication, enabled/deleted
state and presence of clinical fields. No row-level IDs, raw descriptions,
names, image URLs, tokens or credentials are emitted. For example, against a
**disposable local** database with PostgreSQL client tools:

```bash
psql "$READ_ONLY_URL" -X -v ON_ERROR_STOP=1 \
  -c 'BEGIN TRANSACTION READ ONLY;' \
  -f apps/backend-api/scripts/catalog-eligibility-inventory.sql \
  -c 'COMMIT;'
```

Supply the connection securely; never commit it or attach a populated
database dump to a public workflow artifact. Run the query twice against
unchanged data, compare count-only outputs, and reconcile any difference
before proceeding.

### Additive migration and dry-run expectations

1. Take a verified, private, encrypted backup and test restore if the target
   has been populated. For the approved new empty target, the baseline
   inventory should show zero products; any surprise data requires review.
2. Rehearse the existing consolidated prefix on disposable PostgreSQL. Insert
   synthetic mixed records and preserve an exact row snapshot in the local
   test process. The included `catalog-eligibility-migration.mjs` fixture
   requires a loopback test database and explicit environment marker.
3. Apply migration `20261231120000_general_catalog_eligibility` once with
   `prisma migrate deploy`. It adds nullable `description` and non-null
   `catalog_eligible DEFAULT FALSE`. No data backfill or deletion. All existing
   and newly created legacy records remain ineligible regardless of previous
   published/active/type fields.
4. Repeat the deployment using Prisma's ledger, not by manually replaying
   raw ALTER TABLE statements. Second deployment must be a no-op. Verify the
   same aggregate inventory and every prior raw field, ID, association and
   timestamp. Synthetic prefix example: five products, five category
   assignments, one dosage-form assignment, two images, one warning, three
   with legacy clinical fields, **zero eligible/publicly eligible** and zero
   general descriptions both before and after. Do not claim these counts
   represent a production database.
5. Verify list/count/latest/detail and the category membership scope require
   eligible, active, published and not deleted; a separately reviewed
   synthetic eligible product returns its general description and image.
   Public detail/list use legacy-compatible keys but do not serialize medicine
   fields. Existing authorizations and legacy writes remain separate:
   attempted use of the reserved fields is rejected until #59 supplies the
   general-product create/edit/publish validation.
6. Verify authorized `/api/v1/open/products` still returns the same published,
   enabled, nondeleted clinical DTO and filters, and denies unauthorized
   requests. In-repo inventory: the route, shared API/schema, documentation
   and REST examples are the only references to this authenticated feed;
   no verified deployed external consumers are known from this checkout.
   Preserve the compatibility contract for transition. #64 must identify
   real consumer owners (if any) and obtain a decision to migrate or retire
   the feed before launch; its authenticated route must not bypass the
   persistent hidden state after cutover. No external consumer contacted
   or live traffic/logs read in #57.

### Recovery and release boundary

On migration failure, stop and inspect the Prisma ledger and count-only
inventory. Do not mark a failed migration applied or drop new columns to
simulate rollback. Use a restored disposable copy to reproduce and fix the
problem; for an actually populated environment, obtain an approved backup
restore/recovery plan before any write. If application rollback is necessary
after additive success, preserve both columns/data and keep public catalog
paths unavailable until the eligibility-aware API is restored, because old
code would otherwise expose active/published historical items. Do not
remove the authenticated feed without the #64 decision. No #57 operator
should mark real rows eligible through direct SQL; later general validation
(#59), persistent setting (#62), visibility enforcement/feed cutover (#64),
CMS/category/public page integration (#63/#65/#66) and combined acceptance
(#67) are separate prerequisites for release. Existing warm caches must be
purged or made unavailable before enabling catalog traffic. Do not claim
this migration alone is a working catalog toggle or production cutover.

### Explicit general product publication (#59)

The intermediate backend now supports **separate** general write endpoints,
without treating any clinical/legacy row as a general item:

- `POST /api/v1/admin/products/general` (`products.create`) creates a draft.
  A name is required; the category, description and images may be missing.
  Eligibility is set only by this explicit server route, not by the request.
- `PUT /api/v1/admin/products/general/:id` (`products.update`) updates supplied
  fields only; an exact `expectedUpdatedAt` from the last admin response is
  required. Omitted values are retained; explicit null/empty means clear.
- `POST /api/v1/admin/products/general/:id/publish` (`products.update`) accepts
  a patch and validates the exact **resulting** record. An active category,
  meaningful sanitized description and at least one finalized product image
  are required, with no clinical fields. Subsequent active published edits
  must satisfy the same check. Deactivation hides the record; reactivation
  requires the full check. The initial publication timestamp stays fixed.
- The product row is locked and version compared before category locking and
  transactional field/image writes; stale versions return 409. Existing
  images retained by exact URL/public ID keep their database IDs. New images
  require the actor-bound `productImageReceipt` from the verified
  `product-image` direct upload finalize response (24 hours, exact URL and
  provider ID). Sign-only uploads, other upload kinds, altered IDs/URLs,
  expired/foreign receipts and unsafe URLs are rejected. Receipts are not
  persisted in the product or serialized to public responses. This receipt
  mechanism is not a product-asset deletion registry; provider reconciliation
  and durable management are separate operations.
- Descriptions are sanitized, inline image markup removed (use the image
  collection), meaningful content is tested after sanitization. General writes
  reject client-controlled type, publication status, eligibility and clinical
  fields. Legacy write routes remain available for legacy-only records during
  transition, but cannot edit/publish/attach images to eligible general rows.
  Legacy records cannot be converted through the general endpoints. This
  avoids changing or deleting the raw historical clinical data. A deliberate
  legacy conversion policy, if needed, must be separately approved, not
  inferred from existing fields.
- Public list/detail/latest/category membership share active, published,
  eligible, nondeleted, active-category conditions. Product public JSON is a
  narrow allowlist (ID, name, category ID/name, description and image
  information, primary URL); category navigation also returns ID/name only, not historical descriptions/timestamps. Not a clinical DTO with blank medicine fields.
  No raw clinical fields, staff status/version, provider IDs, or receipts.
  The authenticated legacy feed still uses its own existing clinical DTO.
  Public pages use the new contract; the legacy-shaped Next data cache is
  deliberately not upgraded into a public general item. Purge and validate
  actual deployment cache before enabling traffic in #64/#67.

Current CMS form intentionally retains the old legacy endpoint until #63
provides the general form and finalized upload receipt handling. Existing
public list/detail have only the minimum general rendering adapters; the full
optional catalog navigation, page and sitemap presentation is #66. The
persistent setting and external consumer decision remain #62/#64.
The existing [HTTP examples](../apps/backend-api/src/modules/v1/products/general-products.http)
document the explicit general endpoints.
