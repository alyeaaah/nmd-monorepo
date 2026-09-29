# Role Management QA Handoff

## Automated checks

Run on 2026-09-30:

```bash
pnpm --filter internal-dashboard test
pnpm --filter internal-dashboard type-check
pnpm --filter internal-dashboard build
pnpm --filter backend-api type-check
git diff --check
```

Dashboard tests cover:

- Empty/whitespace role name validation.
- Zero-permission roles.
- Hidden create-only machine-name derivation.
- Edit payload omitting immutable `name`.
- Permission dependency transitions: write selects view, clearing view clears writes.
- Per-resource All checked/indeterminate behavior and resource isolation.
- Preserved role-list return paths rejecting external destinations.

The production dashboard build passes. It reports the existing large-chunk warning
only.

## Backend integration

The backend RBAC integration suite is available at
`apps/backend-api/tests/rbac.integration.test.ts`. It requires a local disposable
PostgreSQL database and explicit `RBAC_TEST_DATABASE=1`; those environment
variables were not present in this shell, so the suite was not run in this pass.

Use:

```bash
RBAC_TEST_DATABASE=1 pnpm --filter backend-api exec tsx --test tests/rbac.integration.test.ts
```

## Manual/browser QA still required

Use `http://localhost:5174/dashboard/` with real backend credentials and capture
desktop plus narrow viewport screenshots for:

- `/dashboard/roles`
- `/dashboard/roles/create`
- `/dashboard/roles/:id/edit`

Validate search/status/page requests against the network panel, create/edit/delete
against real backend responses, and the access cases for view-only, revoked,
system-role, assigned-role conflict, and lost-current-user permission.
