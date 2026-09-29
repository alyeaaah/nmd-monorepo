# RBAC Integration Handoff

## Source of truth

`packages/shared-schema/src/v1/permissions.ts` defines the 17 resources and 53
supported action codes. It provides runtime validation and the `PermissionCode`
type to both apps. The versioned `SeedInitialRbac` migration holds a fixed copy
of those 53 rows. Its initial grants go to the existing `admin` role; `user`
and custom roles receive no inferred grants. `SeedSuperAdmin` creates an active
system `superadmin` role with every permission row when that name is absent.
If `superadmin` already exists, its ID, metadata, memberships, and grants are
left unchanged. The migration does not assign the new role to any user. Future
permission rows require a new grant migration; this seed runs only once.
`dashboard.view` is the proposed
Dashboard row absent from the reference permission editor.

The database holds role membership in `user_roles` and grants in
`role_permissions`. Effective permissions are the union of grants from active
roles, resolved from PostgreSQL for each API request. Write actions also require
their resource's `view` code. Auth responses include a derived copy for UI use;
the API never authorizes from that copy or from token claims.

## Setup and disposable verification

Set `DATABASE_URL`, `JWT_SECRET`, and `DB_SSL` for the target environment. Keep
`synchronize: false`. Use the root migration command to apply changes:

```bash
pnpm --filter @repo/shared-schema build
pnpm migration:run
```

Run the integration test only against a local **disposable** PostgreSQL database;
it creates fixture users and roles and removes previous fixture admin memberships
when testing the last-admin invariant. `RBAC_TEST_DATABASE=1` is an explicit
required marker, and the test also requires a localhost database URL.

```bash
RBAC_TEST_DATABASE=1 pnpm --filter backend-api exec tsx --test tests/rbac.integration.test.ts
pnpm --filter backend-api exec tsx --test ../internal-dashboard/tests/dashboardRoutes.test.tsx
pnpm --filter backend-api exec tsx --test ../public-site/tests/returnPath.test.ts
pnpm type-check
pnpm build
```

For a rollback cycle, use only a disposable database. The five reverts remove
`SeedSuperAdmin`, `SeedInitialRbac`, `CreateRolePermissions`,
`CreatePermissions`, then `AlterRolesForRbac`; reapply with the root script.
`SeedSuperAdmin` removes only its own seeded role if unassigned. It preserves an
already-existing role and any assigned seeded role to avoid dropping memberships.

```bash
pnpm --filter backend-api migration:revert
pnpm --filter backend-api migration:revert
pnpm --filter backend-api migration:revert
pnpm --filter backend-api migration:revert
pnpm --filter backend-api migration:revert
pnpm migration:run
```

Verification on a disposable local PostgreSQL 14 database (2026-09-29): all 11
repository migrations applied. Before rollback there were 28 fixture users, 30
memberships, 53 permission rows, and 11 migration records. After the four RBAC
reverts: 28 users, 30 memberships, seven migration records, and neither RBAC
table. After reapplying: 28 users, 30 memberships, 53 permission rows, 53 admin
grants, and 11 migration records. Entity loading, duplicate grant rejection,
foreign keys, invalid codes, view dependency, API authorization, revocation,
delegation, and concurrent last-admin removal passed the integration test.

The `SeedSuperAdmin` migration applied on the same disposable database as
migration 12 and gave a new active system role all 53 grants. Reverting it while
assigned preserved the role and membership. A separate existing-role branch
used a custom `superadmin` UUID, inactive status, non-system flag, and one grant;
up and down both left every value unchanged. The test row was removed and the
normal 53-grant seed restored. API tests cover reserved-role CRUD, assignment by
an existing superadmin, ordinary-admin denial, and last-superadmin removal.

On 2026-09-29, `pnpm migration:run` applied the five pending RBAC migrations to
the backend `.env` Supabase database. `migration:show` reports all 12 source
migrations applied. Read-only verification found 53 permission rows, 53 grants
on `admin`, 53 grants on `superadmin`, and zero grants on `user`. The new
`superadmin` role has no user assignment; no account was auto-promoted.

Workspace type-check and full production build passed. The first build attempt
was blocked by the sandbox's Google Fonts DNS restriction; rerunning with network
access completed the build.
Dashboard route/sidebar and login return-path tests passed. In Safari, direct
unauthenticated entry redirected to the public login page with the local return
path. A synthetic product viewer then saw only Product Management and Products;
`/dashboard` opened Products, `/dashboard/roles` showed Forbidden, and an unknown
dashboard URL showed 404. The browser window changed during the subsequent
revocation check, so the no-access/Logout and same-session UI revocation visuals
remain for a stable browser session. The API revocation test passed.

## Controlled admin bootstrap

The migration never promotes a user. If no existing user holds `admin`, the lead
must select an existing account by UUID, verify that selection, and run this
operation in a transaction. Replace the parameter with the lead-approved UUID;
do not paste credentials into this file.

```sql
BEGIN;
SELECT id, email FROM users WHERE id = :selected_user_id;
INSERT INTO user_roles (user_id, role_id)
SELECT :selected_user_id, id FROM roles WHERE name = 'admin'
ON CONFLICT (user_id, role_id) DO NOTHING;
SELECT COUNT(*) FROM user_roles ur JOIN roles r ON r.id = ur.role_id
WHERE r.name = 'admin';
COMMIT;
```

For a newly seeded `superadmin`, the lead must likewise select an existing user
and explicitly assign the role through a controlled database transaction, using
`WHERE name = 'superadmin'` in the insert above. API assignment of `superadmin`
is restricted to an existing active superadmin; this bootstrap is the initial
path. A pre-existing `superadmin` is never auto-promoted or changed by the seed.

## API contracts

All responses keep `{ data: ... }`; role list adds
`meta: { page, pageSize, total }`. The per-module `.http` files use blank token
and password variables. Role and permission management endpoints:

| Method | Path | Grant |
| --- | --- | --- |
| GET | `/api/v1/permissions` | `roles.view` |
| GET | `/api/v1/roles`, `/api/v1/roles/:id` | `roles.view` |
| POST | `/api/v1/roles` | `roles.view`, `roles.create` |
| PATCH | `/api/v1/roles/:id` | `roles.view`, `roles.update` |
| DELETE | `/api/v1/roles/:id` | `roles.view`, `roles.delete` |
| GET | `/api/v1/users`, `/api/v1/users/:id` | `cms_staff.view` |
| POST | `/api/v1/users` | `cms_staff.view`, `cms_staff.create` |
| PUT | `/api/v1/users/:id/roles` | `cms_staff.view`, `cms_staff.update` |

Products and product categories use their respective `view/create/update/delete`
codes under `/api/v1/admin/products` and `/api/v1/admin/product-categories`.
All writes also require the corresponding view code. The role list accepts
`q`, `isActive`, `page`, and `pageSize` (maximum 100). Missing identity returns
401; missing grant 403; invalid payload 400; missing role 404; duplicate,
reserved, or assigned role conflict 409.

## Adding a module

1. Add its resource metadata and allowed action codes to the shared catalogue.
   Keep the action pair explicit; never add an `all` code. Add a new versioned
   migration to insert the new permission rows and intended initial grants.
2. Apply `requirePermissions("resource.action")` to each backend route. The
   middleware includes `resource.view` for writes. Include negative-access API
   tests and a per-module `.http` example.
3. Add one dashboard route with a view code and place it in the app-local sidebar
   registry. The existing guard and menu consume that registry. Add a visibility
   test for a user with only the new module's grant.

## Review checkpoints

Lead review remains required before merge: verify the catalogue and initial
grant policy (tasks 2-3), enforcement/delegation/last-admin transactions
(tasks 4-7), and the dashboard shell against the reference plus browser negative
cases (tasks 8-12). The automated results above do not stand in for that review.
