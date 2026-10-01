# Dashboard Module Contract Decisions

This document resolves the screen and API ambiguities for the CMS Staff,
Product Category, and Product Management workstreams. It is the planning
contract for issues #3 through #22; runtime schema changes remain assigned to
the later issues named in the table below.

## Decision Table

| Area                          | Decision                                                                                                                                                                                                                                   | Owner / follow-up                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| Response envelope             | Preserve `{ data: ... }`. Paginated lists use `{ data: T[], meta: { page, pageSize, total } }`. Validation errors use `{ error: "Validation failed", issues: ZodIssue[] }`. Conflicts use `{ error: string }`.                             | Shared schema in #3, #11, #14.                       |
| Pagination                    | Internal dashboard management lists accept `q`, `page`, `pageSize`; `pageSize` defaults to 20 and is capped at 100. Existing unpaginated consumers keep their response until the relevant module issue updates both consumer and contract. | #4 staff, #11 categories, #15 products.              |
| Detail endpoints              | Management detail endpoints return the same DTO shape as list items plus full nested/edit-only fields. Missing records return 404.                                                                                                         | #4, #11, #15.                                        |
| Create/update semantics       | `POST` creates and returns the saved DTO. `PATCH` is preferred for partial metadata updates; existing `PUT` may remain compatible until touched module work migrates callers. Empty update bodies return 400.                              | #4, #11, #15.                                        |
| Delete semantics              | Deletion is safe-lifecycle, not hard removal by default. Product and category records use soft delete where already present. Staff removal disables dashboard access instead of deleting the user row.                                     | #5, #11, #13, #21.                                   |
| Draft rules                   | Product draft records may omit publish-required content; published records must satisfy all public detail requirements. Public product surfaces show only published and active records.                                                    | #14, #15, #18, #21.                                  |
| Product state enum            | Add `publicationStatus: "draft" \| "published"` to products. Keep `isActive` as operational visibility. Draft + inactive is allowed. Published + inactive is hidden from public surfaces.                                                  | #14.                                                 |
| Category state                | Product categories keep boolean `status` for active/inactive. Categories cannot be deleted while active products reference them; they can be deactivated.                                                                                  | #11, #13.                                            |
| Staff lifecycle enum          | Add `staffStatus: "waiting" \| "active" \| "disabled"` for dashboard staff. `waiting` means invited/onboarded but not fully accepted. `disabled` means no dashboard access.                                                                | #3, #6.                                              |
| Staff Waiting -> Active       | A waiting staff member becomes active after invitation acceptance, password setup or SSO bind, and any configured MFA requirement is satisfied.                                                                                            | #6, #7.                                              |
| Staff disable/remove          | Disable immediately prevents auth context from granting internal permissions. Removal from CMS Staff UI maps to disable unless a later data-retention policy explicitly allows deletion.                                                   | #5, #9, #10.                                         |
| MFA                           | MFA provider and verification flow are not implemented by placeholders. The contract records `mfaRequired` and `mfaVerifiedAt`; provider integration must be selected before enforcing MFA in production.                                  | #7; owner: lead + auth owner.                        |
| Role multiplicity             | Staff users can have multiple active roles. Effective permissions are the union of active roles. Inactive roles and disabled users contribute no permissions.                                                                              | Already covered by RBAC work; reused by #4, #8, #10. |
| Staff scope                   | Add staff space scope as an explicit relation/field owned by the Spaces module. Until the Spaces owner defines entities, staff APIs expose `spaceScopeIds: string[]` and do not invent fake production values.                             | #3, #8; owner: Spaces owner.                         |
| Limited option endpoints      | Dependency dropdowns use limited option endpoints with their own view permissions, not full management permissions.                                                                                                                        | #4, #11, #15.                                        |
| Public auth DTO compatibility | Keep existing `roles: string[]`. Additive fields such as `permissions` default to `[]`, denying access when missing. Login/register token shape remains unchanged.                                                                         | Existing RBAC contract; verify in #22.               |
| Permissions                   | Staff uses `cms_staff.*`, categories use `product_categories.*`, products use `products.*`. Writes require the matching `view` grant plus action grant. Option endpoints require the module's `view` grant.                                | Existing permission catalogue; verify in #22.        |

## Endpoint Contracts

### CMS Staff

Required schema changes are allocated to STAFF-01 (#3). CRUD, pagination, role
lookups, lifecycle enforcement, onboarding, MFA, and scope persistence are
implemented by STAFF-02 through STAFF-08.

| Endpoint                                             | Permission                            | Contract                                                                                                                                   |
| ---------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/v1/users?q=&status=&role=&page=&pageSize=` | `cms_staff.view`                      | Paginated staff list. Backwards compatibility: existing unpaginated `GET /api/v1/users` consumers continue until #4 updates known callers. |
| `GET /api/v1/users/:id`                              | `cms_staff.view`                      | Staff detail with roles, status, MFA summary, and space scopes.                                                                            |
| `POST /api/v1/users`                                 | `cms_staff.view` + `cms_staff.create` | Creates a dashboard staff account or invitation. Not a public registration path.                                                           |
| `PATCH /api/v1/users/:id`                            | `cms_staff.view` + `cms_staff.update` | Updates profile metadata, status, MFA requirement, and scopes where allowed.                                                               |
| `PUT /api/v1/users/:id/roles`                        | `cms_staff.view` + `cms_staff.update` | Replaces role memberships with delegation and last-admin protection.                                                                       |
| `GET /api/v1/roles/options?q=&pageSize=`             | `cms_staff.view`                      | Limited active role options: `id`, `name`, `label`, `isSystem`. Does not require `roles.view`.                                             |

Example list response:

```json
{
  "data": [
    {
      "id": "7cc99f42-6e3b-495d-8e60-50978a15f5db",
      "email": "editor@example.com",
      "name": "Content Editor",
      "avatarUrl": null,
      "authProvider": "credentials",
      "roles": ["content_editor"],
      "staffStatus": "active",
      "mfaRequired": false,
      "mfaVerifiedAt": null,
      "spaceScopeIds": [],
      "emailVerifiedAt": "2026-09-30T06:00:00.000Z",
      "createdAt": "2026-09-30T06:00:00.000Z",
      "updatedAt": "2026-09-30T06:00:00.000Z"
    }
  ],
  "meta": { "page": 1, "pageSize": 20, "total": 1 }
}
```

Example create request:

```json
{
  "email": "new.staff@example.com",
  "name": "New Staff",
  "roles": ["product_editor"],
  "staffStatus": "waiting",
  "mfaRequired": true,
  "spaceScopeIds": []
}
```

Example conflict:

```json
{ "error": "Email already registered" }
```

Example field error:

```json
{
  "error": "Validation failed",
  "issues": [
    {
      "code": "invalid_string",
      "path": ["email"],
      "message": "Invalid email"
    }
  ]
}
```

## Product Categories

Required pagination and lifecycle rules are allocated to CAT-01 (#11). Hooks,
list UI, create/edit, and delete confirmation are allocated to CAT-02 and
CAT-03.

| Endpoint                                                                | Permission                                              | Contract                                                                        |
| ----------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `GET /api/v1/admin/product-categories?q=&status=&page=&pageSize=`       | `product_categories.view`                               | Paginated management list.                                                      |
| `GET /api/v1/admin/product-categories/:id`                              | `product_categories.view`                               | Category detail.                                                                |
| `POST /api/v1/admin/product-categories`                                 | `product_categories.view` + `product_categories.create` | Creates category.                                                               |
| `PATCH /api/v1/admin/product-categories/:id`                            | `product_categories.view` + `product_categories.update` | Partial update. Existing `PUT` remains compatible until callers move.           |
| `DELETE /api/v1/admin/product-categories/:id`                           | `product_categories.view` + `product_categories.delete` | Soft delete if unused; 409 if active products reference it.                     |
| `GET /api/v1/admin/product-categories/options?q=&status=true&pageSize=` | `products.view`                                         | Limited options for product forms. Does not require category management grants. |

Example list response:

```json
{
  "data": [
    {
      "id": "12",
      "name": "Prescription Medicine",
      "description": "Medicines supplied through healthcare professionals.",
      "status": true,
      "createdAt": "2026-09-30T06:00:00.000Z",
      "updatedAt": "2026-09-30T06:00:00.000Z",
      "deletedAt": null
    }
  ],
  "meta": { "page": 1, "pageSize": 20, "total": 1 }
}
```

Example create/update payload:

```json
{
  "name": "Consumer Health",
  "description": "Over-the-counter products.",
  "status": true
}
```

Example conflict:

```json
{ "error": "Category is assigned to active products" }
```

## Products

Required publication-state schema changes are allocated to PROD-01 (#14).
Queries, save behavior, upload, form fields, and draft/publish integration are
allocated to PROD-02 through PROD-08.

| Endpoint                                                                                 | Permission                          | Contract                                                                          |
| ---------------------------------------------------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------- |
| `GET /api/v1/admin/products?q=&categoryId=&publicationStatus=&isActive=&page=&pageSize=` | `products.view`                     | Paginated management list.                                                        |
| `GET /api/v1/admin/products/:id`                                                         | `products.view`                     | Full product detail for edit.                                                     |
| `POST /api/v1/admin/products`                                                            | `products.view` + `products.create` | Creates draft or published product atomically with images, dosages, and warnings. |
| `PATCH /api/v1/admin/products/:id`                                                       | `products.view` + `products.update` | Partial update. Existing `PUT` remains compatible until callers move.             |
| `DELETE /api/v1/admin/products/:id`                                                      | `products.view` + `products.delete` | Soft delete.                                                                      |
| `POST /api/v1/admin/products/:id/images`                                                 | `products.view` + `products.update` | Authenticated upload metadata endpoint from PROD-03.                              |

Draft to published behavior:

- `draft -> published` requires category, name, dosage form, indication,
  composition, package, ATC classification, at least one primary image, and all
  non-empty dosage/warning rows to validate.
- `published -> draft` is allowed and removes the product from public product
  surfaces immediately.
- Published products with `isActive: false` remain hidden from public product
  surfaces.

Example list response:

```json
{
  "data": [
    {
      "id": "101",
      "categoryId": "12",
      "category": {
        "id": "12",
        "name": "Prescription Medicine",
        "status": true
      },
      "name": "Dexa Sample",
      "dosageForm": "tablet",
      "publicationStatus": "draft",
      "isActive": true,
      "primaryImageUrl": null,
      "createdAt": "2026-09-30T06:00:00.000Z",
      "updatedAt": "2026-09-30T06:00:00.000Z",
      "deletedAt": null
    }
  ],
  "meta": { "page": 1, "pageSize": 20, "total": 1 }
}
```

Example create request:

```json
{
  "categoryId": "12",
  "name": "Dexa Sample",
  "dosageForm": "tablet",
  "publicationStatus": "draft",
  "isActive": true,
  "indication": null,
  "composition": null,
  "package": null,
  "flavour": null,
  "atcClassification": null,
  "dosages": [],
  "images": [],
  "warnings": []
}
```

Example publish validation error:

```json
{
  "error": "Validation failed",
  "issues": [
    {
      "code": "custom",
      "path": ["images"],
      "message": "Published products require a primary image"
    }
  ]
}
```

Example conflict:

```json
{ "error": "Product name already exists in this category" }
```

## Compatibility Notes

- Existing public auth DTOs keep `roles: string[]`; `permissions` is additive
  and defaults to `[]` in clients and schemas. Missing permissions must deny
  access.
- Existing unpaginated product/category/user list consumers remain valid until
  their module issue updates the corresponding screen and tests. The migration
  path is to add paginated responses in shared schema, then update known
  dashboard consumers in the same PR.
- Existing product/category/RBAC migrations stay intact. New columns required
  by this document belong to STAFF-01 (#3) and PROD-01 (#14).
- No fake MFA provider IDs, fake space IDs, or placeholder production values
  are acceptable. If the provider or Spaces entity is unresolved, the relevant
  issue must keep that item blocked with owner named above.
