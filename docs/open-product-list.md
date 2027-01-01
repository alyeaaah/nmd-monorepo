# Open product list API

Returns a paginated collection of active, published products with full product details, including category, dosage entries, images, and warnings.

```http
GET /api/v1/open/products
Accept: application/json
Authorization: Bearer <access-token>
```

The `open` path requires authentication. The token must belong to a user with the effective `products.view` permission. Permissions follow the existing staff eligibility and active-role rules. Use the access token issued by the existing authentication flow; this endpoint does not define a separate API-key mechanism.

The example backend origin is `https://api.example.com/`. Replace it with the deployed API origin when integrating.

## Getting an access token

The login endpoint issues the session token as an HttpOnly `dx_session` cookie containing a JWT. That JWT is the access token used throughout this document. Capture it from the response's `set-cookie` header.

```sh
TOKEN=$(curl --silent \
  --url 'https://api.example.com/api/v1/auth/login' \
  --header 'content-type: application/json' \
  --data-raw '{"email":"{{email}}","password":"{{password}}"}' \
  --dump-header - \
  --output /dev/null \
  | sed -n 's/^[Ss]et-[Cc]ookie:[[:space:]]*dx_session=\([^;]*\).*/\1/p' \
  | tr -d '\r')
printf '%s\n' "$TOKEN"
```

The `set-cookie` header includes two cookies: `dx_session` (the JWT token) and `dx_signed_in` (a non-secret hint). Use the `dx_session` value as the bearer token:

```sh
curl 'https://api.example.com/api/v1/open/products' \
  --header 'Accept: application/json' \
  --header "Authorization: Bearer $TOKEN"
```

Alternatively, keep the cookies in a jar so curl sends them automatically on subsequent requests:

```sh
curl --silent \
  --url 'https://api.example.com/api/v1/auth/login' \
  --header 'content-type: application/json' \
  --data-raw '{"email":"{{email}}","password":"{{password}}"}' \
  --cookie-jar cookies.txt

curl 'https://api.example.com/api/v1/open/products' \
  --header 'Accept: application/json' \
  --cookie cookies.txt
```

Notes:

- `dx_session` is HttpOnly and scoped to the API domain. curl does not run in a browser, so read it from the `set-cookie` header or reuse it from the cookie jar as shown above.
- Set `{{email}}` / `{{password}}` to a staff account that holds the `products.view` permission.
- The token is a JWT and expires according to the server's `JWT_EXPIRES_IN`; obtain a new one when requests start returning `401`.

## Query parameters

All parameters are optional. Send query parameters directly in the URL; there is no request body.

| Parameter    | Type              | Default | Behavior                                                                                                                                                                    |
| ------------ | ----------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `page`       | Integer           | `1`     | Page number, starting at 1. Must be at least 1.                                                                                                                             |
| `pageSize`   | Integer           | `20`    | Products per page. Allowed range: 1–100.                                                                                                                                    |
| `q`          | String            | Omitted | Case-insensitive substring search across product `name`, `indication`, and `composition`. Leading/trailing whitespace is trimmed; the result must contain 1–128 characters. |
| `categoryId` | Numeric ID string | Omitted | Exact product category ID, for example `"1"`. Must contain digits only.                                                                                                     |

Search and category filters are combined: a result must satisfy both when both are supplied. Omit `q` to disable search; `q=` or whitespace-only search is invalid. Search does not directly match `dosageForm` or category names.

The service always restricts products to:

- `isActive: true`
- `publicationStatus: "PUBLISHED"`
- `deletedAt: null`

`isActive` and `publicationStatus` are not supported filters for this endpoint; passing them does not override these restrictions. Product category status is not an additional visibility filter.

Results are ordered by `publishedAt` descending, then `createdAt` descending, then product ID descending. Images and warnings are each ordered by `sortOrder` ascending.

## Request examples

Default listing:

```sh
curl 'https://api.example.com/api/v1/open/products' \
  --header 'Accept: application/json' \
  --header "Authorization: Bearer ${ACCESS_TOKEN}"
```

Search within a category and request the second page:

```sh
curl --get 'https://api.example.com/api/v1/open/products' \
  --header 'Accept: application/json' \
  --header "Authorization: Bearer ${ACCESS_TOKEN}" \
  --data-urlencode 'q=example tablet' \
  --data-urlencode 'categoryId=1' \
  --data-urlencode 'page=2' \
  --data-urlencode 'pageSize=10'
```

Set `ACCESS_TOKEN` to your issued access token before running these examples. Existing REST Client requests are available in [products.http](../apps/backend-api/src/modules/v1/open/products.http).

## Success response

**Status:** `200 OK` · **Content-Type:** `application/json`

Illustrative response; product text and identifiers below are sample data:

```json
{
  "data": [
    {
      "id": "42",
      "categoryId": "1",
      "category": {
        "id": "1",
        "name": "Example category",
        "description": "Sample category description",
        "status": true,
        "createdAt": "2026-10-01T08:00:00.000Z",
        "updatedAt": "2026-10-01T08:00:00.000Z",
        "deletedAt": null
      },
      "name": "Example Tablet",
      "dosageForm": "tablet",
      "isActive": true,
      "publicationStatus": "PUBLISHED",
      "publishedAt": "2026-10-20T08:00:00.000Z",
      "indication": "Sample indication content",
      "composition": "Sample composition content",
      "package": "Sample package description",
      "flavour": null,
      "atcClassification": "EXAMPLE",
      "dosages": [
        {
          "id": "22a7b8ea-ae8b-4ab3-9403-1bd69992e5ca",
          "labelTitle": "Example dosage label",
          "description": "Sample dosage content"
        }
      ],
      "images": [
        {
          "id": "101",
          "imageUrl": "https://example.com/products/example-tablet.png",
          "publicId": "products/example-tablet",
          "isPrimary": true,
          "sortOrder": 0,
          "createdAt": "2026-10-01T08:00:00.000Z"
        }
      ],
      "warnings": [
        {
          "id": "201",
          "labelTitle": "Example warning label",
          "status": "CONSULT_DOCTOR",
          "description": "Sample warning content",
          "sortOrder": 0,
          "createdAt": "2026-10-01T08:00:00.000Z"
        }
      ],
      "createdAt": "2026-10-01T08:00:00.000Z",
      "updatedAt": "2026-10-20T08:00:00.000Z",
      "deletedAt": null
    }
  ],
  "meta": {
    "page": 1,
    "pageSize": 20,
    "total": 1
  }
}
```

### Product fields

All fields are present in each returned product; fields marked nullable can contain `null`.

| Field                                                                  | Type                           | Description                                                                                                                                                                                       |
| ---------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                                                                   | String                         | Product ID. Numeric database IDs are serialized as strings.                                                                                                                                       |
| `categoryId`                                                           | String or null                 | Assigned category ID.                                                                                                                                                                             |
| `category`                                                             | Object or null                 | Category with `id`, `name`, nullable `description`, boolean `status`, `createdAt`, `updatedAt`, and nullable `deletedAt`.                                                                         |
| `name`                                                                 | String                         | Product name.                                                                                                                                                                                     |
| `dosageForm`                                                           | `"tablet"`, `"syrup"`, or null | Dosage form.                                                                                                                                                                                      |
| `isActive`                                                             | Boolean                        | Always `true` for this endpoint.                                                                                                                                                                  |
| `publicationStatus`                                                    | String                         | Always `"PUBLISHED"` for this endpoint.                                                                                                                                                           |
| `publishedAt`                                                          | ISO 8601 string or null        | Publication timestamp.                                                                                                                                                                            |
| `indication`, `composition`, `package`, `flavour`, `atcClassification` | String or null                 | Product information.                                                                                                                                                                              |
| `dosages`                                                              | Array                          | Entries with UUID `id`, nullable `labelTitle`, and nullable `description`.                                                                                                                        |
| `images`                                                               | Array                          | Entries with string `id`, nullable `imageUrl` and `publicId`, boolean `isPrimary`, numeric `sortOrder`, and `createdAt`.                                                                          |
| `warnings`                                                             | Array                          | Entries with string `id`, nullable `labelTitle`, nullable `description`, nullable `status`, numeric `sortOrder`, and `createdAt`. A non-null status is `"CONSULT_DOCTOR"` or `"NOT_RECOMMENDED"`. |
| `createdAt`, `updatedAt`                                               | ISO 8601 string                | Product creation and last-update timestamps.                                                                                                                                                      |
| `deletedAt`                                                            | Null                           | Deleted products are excluded.                                                                                                                                                                    |

Related collections can be empty. Treat IDs as strings rather than converting database IDs to JavaScript numbers. Timestamp fields use ISO 8601 strings, for example `2026-10-20T08:00:00.000Z`.

### Pagination

| Field           | Meaning                                                                       |
| --------------- | ----------------------------------------------------------------------------- |
| `meta.page`     | Requested page.                                                               |
| `meta.pageSize` | Requested page size, or its default.                                          |
| `meta.total`    | Total matching products across all pages, after visibility and query filters. |

Calculate page count as `Math.ceil(meta.total / meta.pageSize)`. There is no next-page cursor. If no products match, the response is `200` with `data: []` and `meta.total: 0`. A page beyond the last page also returns `data: []`, retaining the actual matching total and requested pagination values.

## Errors

| Status | Meaning                                                                                             | Response                                            |
| ------ | --------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `400`  | Query validation failed, such as `page=0`, `pageSize=101`, blank `q`, or a nonnumeric `categoryId`. | `{ "error": "Validation failed", "issues": [...] }` |
| `401`  | Missing, invalid, or expired bearer token, or token subject cannot be resolved.                     | `{ "error": "Invalid or missing bearer token" }`    |
| `403`  | Authenticated user lacks effective `products.view`.                                                 | `{ "error": "Insufficient permissions" }`           |
| `404`  | Catalog hidden or setting unavailable; no data and no-store. | `{"error":"Catalog unavailable","code":"CATALOG_UNAVAILABLE"}` |
| `500`  | Unexpected server or database error.                                                                | `{ "error": "<error message>" }`                    |

The `issues` array on a `400` response contains the Zod validation issue details, including the affected parameter path and validation message. An empty collection while enabled is successful, not a `404`. A hidden/unavailable catalog is now a separate deterministic `404 CATALOG_UNAVAILABLE` with `Cache-Control: no-store`. Authentication and effective `products.view` are checked first; no catalog data is read when hidden.

- For detail, see [`session.ts`](../apps/backend-api/src/modules/v1/auth/session.ts) — the `dx_session` cookie name, JWT signing, and bearer-token acceptance live here.
- For the login endpoint shape, see [`auth.controller.ts`](../apps/backend-api/src/modules/v1/auth/auth.controller.ts) and [`auth.http`](../apps/backend-api/src/modules/v1/auth/auth.http).

## Source contracts

- [Route and permission check](../apps/backend-api/src/modules/v1/open/products.router.ts)
- [Filtering, ordering, pagination, and DTO mapping](../apps/backend-api/src/modules/v1/open/products.service.ts)
- [Shared request/response schemas](../packages/shared-schema/src/v1/products.ts): `openProductListQuerySchema`, `openProductListResponseSchema`, and `productDtoSchema`.

### General catalog transition (#57, #64)

The general public catalog has a separate default-deny eligibility field.
When the persisted Show products setting is enabled, this does **not** change
the authenticated open feed filters, permissions, response fields or clinical
content during transition. OFF/missing/read failure denies the feed. No
external consumer was identified in source-only research; its purpose is
authenticated integrations. The maintainer has since confirmed there are no
external consumers and agreed on planned retirement (decision below). The migration inventory and recovery guidance are in the
[migration rollout runbook](migration-rollout-runbook.md#general-catalog-eligibility--s06-01-57).

The #59 general write routes and public product DTO are separate from this
authenticated legacy endpoint. The actual legacy response retains `type`,
`dosageFormId` and `dosageForm` (a nested summary containing `id`, `name` and
`iconUrl`, or null), as verified against the shared schema and real synthetic
API; older example strings in historical documentation should not be used as
the contract. Its raw/URL-encoded clinical field search, filters and grants
remain in effect during transition. No general description, eligibility or
media receipt is added to this feed. The maintainer's direct confirmation
below supersedes the uncertainty of the source-only inventory; it is not
evidence from production traffic logs.

### Consumer inventory and release decision

On 2026-12-31, the exact NMDC source review found the service, shared API
declaration, tests and HTTP/docs, not a separately deployed consumer. A
limited GitHub code search in the connected owner account
(`"/api/v1/open/products" user:alyeaaah` and
`"openProductsApi" user:alyeaaah`) returned four and three references,
respectively, all provider definitions/docs/tests in a separate source
repository. These are not evidence that the other application consumes
NMDC's feed. Separate-project identifiers and source are not copied here. The index did not return even the known
NMDC source, so this is not an exhaustive inventory. No external/private
client, running service, credentials or traffic logs were inspected.

**Maintainer decision (2026-12-31, 22:42 WIB):** Zau confirmed there are
no external consumers of NMDC Feed's authenticated legacy product endpoint and
agreed to planned retirement. This is the maintainer's inventory confirmation,
not an inferred absence from code search or independently inspected production
traffic. No consumer migration is needed on that confirmation.

**Agreed retirement plan:** keep the existing authenticated contract and
permissions while the setting is ON and deny it before catalog access while
OFF/unavailable. Do not add clinical fields to any public endpoint. Prepare a
separate versioned removal change with route/shared-contract/docs updates,
tests that the retired route is unavailable and auth/public eligibility
remain intact, and explicit release review before any public cutover. If an
unexpected consumer is discovered before removal, stop retirement and agree a
compatibility/migration plan with the maintainer. No real credentials rotated
or revoked, no live traffic inspected, and no production rollout in this PR.
The #64 consumer decision is recorded; #67 integration acceptance and separate
removal/release review remain required. This PR implements the current gate,
not the removal itself.
