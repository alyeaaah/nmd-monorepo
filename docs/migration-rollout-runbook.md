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
